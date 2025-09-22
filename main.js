async function loadShader(url) {
  const response = await fetch(url);
  return await response.text();
}

async function init() {
  const canvas = document.getElementById("canvas");
  const gl = canvas.getContext("webgl2");

  // シェーダーのソースコードを読み込む
  const vertexShaderSource = await loadShader("./fluid-marble-dither.vert");
  const fragmentShaderSource = await loadShader("./fluid-marble-dither.frag");

  const vertexShader = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vertexShader, vertexShaderSource);
  gl.compileShader(vertexShader);

  const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fragmentShader, fragmentShaderSource);
  gl.compileShader(fragmentShader);

  const shaderProgram = gl.createProgram();
  gl.attachShader(shaderProgram, vertexShader);
  gl.attachShader(shaderProgram, fragmentShader);
  gl.linkProgram(shaderProgram);
  gl.useProgram(shaderProgram);

  // バッファの作成と設定
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);

  // canvasの幅と高さの半分の大きさの矩形の頂点データ
  const positions = new Float32Array([
    -1.0, -1.0,
     1.0, -1.0,
    -1.0,  1.0,
     1.0,  1.0,
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

  const positionAttributeLocation = gl.getAttribLocation(shaderProgram, "aPosition");
  gl.enableVertexAttribArray(positionAttributeLocation);
  gl.vertexAttribPointer(positionAttributeLocation, 2, gl.FLOAT, false, 0, 0);

  // uniform locationの取得
  const uTimeLocation = gl.getUniformLocation(shaderProgram, "uTime");

  let startTime = Date.now();

  // 描画
  function drawScene() {
    // 時間の更新
    const currentTime = Date.now();
    const elapsedTime = (currentTime - startTime) * 0.001; // 秒単位に変換

    // uniformsの設定
    gl.uniform1f(uTimeLocation, elapsedTime);

    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ウィンドウサイズに合わせてcanvasのサイズを変更
  function resizeCanvasToDisplaySize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  // アニメーションループ
  function animate() {
    drawScene();
    requestAnimationFrame(animate);
  }

  // ウィンドウリサイズイベントに対するリスナーを設定
  window.addEventListener("resize", resizeCanvasToDisplaySize);

  // 初期表示時にもリサイズを実行
  resizeCanvasToDisplaySize();

  // アニメーション開始
  animate();
}

// DOMContentLoadedイベントで初期化
document.addEventListener("DOMContentLoaded", init);
