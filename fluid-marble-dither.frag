#version 300 es

precision highp float;

in vec2 vTextureCoord;
out vec4 outColor;

uniform float uTime;

// --- Configuration Constants ---
const float PIXEL_SCALE = 4.0;           // ディザリングのピクセルサイズ
const float BLACK_THRESHOLD = 0.3;       // 黒領域の閾値
const float WHITE_THRESHOLD = 0.7;       // 前景色領域の閾値
const float CONTRAST_POWER = 1.5;        // コントラストの強度
const int FBM_OCTAVES = 5;               // FBMのオクターブ数

// ノイズのスケールとスピード設定
const float NOISE1_SCALE = 0.15;
const float NOISE1_SPEED = 0.021;
const float NOISE2_SCALE = 0.23;
const vec2 NOISE2_SPEED = vec2(0.037, 0.07);
const float NOISE3_SCALE = 0.47;
const vec2 NOISE3_INFLUENCE = vec2(0.49, 0.5);

// ノイズの重み
const vec3 NOISE_WEIGHTS = vec3(0.5, 0.3, 0.2);

// カラー設定
const vec3 BACKGROUND_COLOR = vec3(0.129);
const vec3 PATTERN_COLOR = vec3(0.25);

// --- Simplex Noise Helper Functions ---
vec3 mod289(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec2 mod289(vec2 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec3 permute(vec3 x) {
  return mod289(((x*34.0)+1.0)*x);
}

// シンプレックスノイズ 2D
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187,  // (3.0-sqrt(3.0))/6.0
                      0.366025403784439,  // 0.5*(sqrt(3.0)-1.0)
                     -0.577350269189626,  // -1.0 + 2.0 * C.x
                      0.024390243902439); // 1.0 / 41.0

  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);

  vec2 i1;
  i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);

  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;

  i = mod289(i);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
    + i.x + vec3(0.0, i1.x, 1.0 ));

  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m ;
  m = m*m ;

  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;

  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );

  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// FBM (Fractal Brownian Motion)
float fbm(vec2 p, float time) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 2.0;
  const float lacunarity = 2.5;  // 周波数の増加率
  const float gain = 0.5;         // 振幅の減衰率
  const float timeScale = 0.1;   // 時間の影響度

  for(int i = 0; i < FBM_OCTAVES; i++) {
    value += amplitude * snoise(p * frequency + time * timeScale);
    frequency *= lacunarity;
    amplitude *= gain;
  }

  return value;
}

// 4x4 Ordered Dithering (Bayer Matrix)
float getDitherThreshold(vec2 position) {
  const mat4 bayerMatrix = mat4(
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  ) / 16.0;

  vec2 scaledPos = floor(position / PIXEL_SCALE);
  ivec2 matrixPos = ivec2(mod(scaledPos, 4.0));
  return bayerMatrix[matrixPos.y][matrixPos.x];
}

// 複数のノイズレイヤーを組み合わせてマーブル模様を生成
float generateMarblePattern(vec2 uv) {
  // 異なるスケールと動きを持つノイズレイヤー
  float noise1 = fbm(uv * NOISE1_SCALE + vec2(uTime * NOISE1_SPEED), uTime);
  float noise2 = fbm(uv * NOISE2_SCALE - NOISE2_SPEED * uTime, uTime);

  // 前のノイズの結果を使って歪みを加える
  vec2 distortion = vec2(noise1, noise2) * NOISE3_INFLUENCE;
  float noise3 = snoise(uv * NOISE3_SCALE + distortion);

  // ノイズを重み付けして結合
  float combined = dot(vec3(noise1, noise2, noise3), NOISE_WEIGHTS);

  // 0-1の範囲に正規化
  return combined * 0.5 + 0.5;
}

// コントラスト調整（S字カーブ）
float adjustContrast(float value, float power) {
  return pow(value, power);
}

// 3値化（黒・ディザリング・前景色）
float quantizeWithDither(float value, vec2 pixelCoord) {
  if (value < BLACK_THRESHOLD) {
    return 0.0;  // 完全な黒
  } else if (value > WHITE_THRESHOLD) {
    return 1.0;  // 完全な前景色
  } else {
    // 中間領域：ディザリング適用
    float remapped = (value - BLACK_THRESHOLD) / (WHITE_THRESHOLD - BLACK_THRESHOLD);
    float ditherThreshold = getDitherThreshold(pixelCoord);
    return step(ditherThreshold, remapped);
  }
}

void main() {
  vec2 uv = vTextureCoord;
  vec2 pixelCoord = floor(gl_FragCoord.xy);

  // マーブル模様の生成
  float marbleNoise = generateMarblePattern(uv);

  // コントラスト調整
  float contrastedNoise = adjustContrast(marbleNoise, CONTRAST_POWER);

  // 3値化とディザリング処理
  float quantized = quantizeWithDither(contrastedNoise, pixelCoord);

  // 最終的な色の合成
  vec3 finalColor = mix(BACKGROUND_COLOR, PATTERN_COLOR, quantized);

  outColor = vec4(finalColor, 1.0);
}
