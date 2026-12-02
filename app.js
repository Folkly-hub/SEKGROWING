/**
 * SEK GROWING — Agricultural Field & Carbon Intelligence Platform
 * Clean, Professional, Real Satellite Map & Live Weather (IPCC Standards)
 */

let map;
let drawnItems;
let currentLayer = null;
let currentAreaStats = null;
let currentWeatherData = null;
let isAwdActive = true;
let samplePlotIndex = -1;
let currentValidation = null;
let carbonLayer = null;
let carbonLayerActive = false;

// ขอบเขตพิกัดประเทศไทย (Thailand Boundary Bounds)
const THAILAND_BOUNDS = [
  [5.5, 97.2],   // ใต้สุด-ตะวันตก
  [20.6, 105.8]  // เหนือสุด-ตะวันออก
];

// แปลงตัวอย่างสำหรับทดสอบระบบ
const SAMPLE_PLOTS = [
  {
    name: "แปลงนาข้าวสาธิต (จ.นครสวรรค์ - ลุ่มน้ำเจ้าพระยา)",
    lat: 15.7680,
    lng: 100.0250,
    polygonCoords: [
      [15.7695, 100.0235],
      [15.7702, 100.0265],
      [15.7668, 100.0270],
      [15.7662, 100.0240]
    ]
  },
  {
    name: "แปลงนาข้าวสาธิต (จ.ร้อยเอ็ด - ทุ่งกุลาร้องไห้)",
    lat: 15.5840,
    lng: 103.6820,
    polygonCoords: [
      [15.5860, 103.6800],
      [15.5875, 103.6840],
      [15.5830, 103.6850],
      [15.5815, 103.6810]
    ]
  },
  {
    name: "จุดทดสอบ: เขตบ้านเรือน/ชุมชนหนาแน่น (กทม.) [ทดสอบระบบเตือน]",
    lat: 13.7563,
    lng: 100.5018,
    polygonCoords: [
      [13.7570, 100.5005],
      [13.7575, 100.5030],
      [13.7550, 100.5032],
      [13.7548, 100.5008]
    ]
  },
  {
    name: "จุดทดสอบ: แม่น้ำเจ้าพระยา (แหล่งน้ำเปิด) [ทดสอบระบบเตือน]",
    lat: 13.7455,
    lng: 100.4900,
    polygonCoords: [
      [13.7468, 100.4892],
      [13.7468, 100.4908],
      [13.7442, 100.4908],
      [13.7442, 100.4892]
    ]
  }
];

document.addEventListener("DOMContentLoaded", () => {
  initSplashScreen();
  initMap();
  setupUIEventListeners();
  resetToPromptState();
});

// 0. หน้าต้อนรับนับถอยหลัง 5 วินาทีก่อนเข้าสู่แผนที่
function initSplashScreen() {
  const splash = document.getElementById("splashScreen");
  const numEl = document.getElementById("splashCountNum");
  const textEl = document.getElementById("splashCountText");
  const progressEl = document.getElementById("splashProgressFill");
  const skipBtn = document.getElementById("splashSkipBtn");
  if (!splash) return;

  let secondsLeft = 5;
  let timer = null;

  const closeSplash = () => {
    if (timer) clearInterval(timer);
    splash.classList.add("fade-out");
    setTimeout(() => {
      splash.style.display = "none";
      if (map) map.invalidateSize();
    }, 600);
  };

  // เริ่มขยับแถบโหลด 0 -> 100% ใน 5 วินาที
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (progressEl) progressEl.style.width = "100%";
    });
  });

  timer = setInterval(() => {
    secondsLeft--;
    if (secondsLeft >= 1) {
      if (numEl) numEl.innerText = secondsLeft;
      if (textEl) textEl.innerText = secondsLeft;
    } else {
      closeSplash();
    }
  }, 1000);

  skipBtn?.addEventListener("click", closeSplash);
}

// 1. แผนที่ภาพถ่ายดาวเทียมความคมชัดสูง สโคปประเทศไทย
function initMap() {
  const googleSat = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
    maxZoom: 20,
    attribution: '© Google Satellite'
  });

  const esriSat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: '© Esri Satellite'
  });

  const bounds = L.latLngBounds(THAILAND_BOUNDS[0], THAILAND_BOUNDS[1]);

  map = L.map('map', {
    center: [13.1, 101.2],
    zoom: 6,
    minZoom: 6,
    maxZoom: 19,
    maxBounds: bounds,
    maxBoundsViscosity: 0.9,
    layers: [googleSat]
  });

  L.control.layers({
    "ภาพดาวเทียม Google": googleSat,
    "ภาพดาวเทียม Esri": esriSat
  }, null, { position: 'topright' }).addTo(map);

  drawnItems = new L.FeatureGroup();
  map.addLayer(drawnItems);

  setupDrawingTools();
  setupCarbonLayer();
}

// 1b. ตั้งค่า Carbon Layer (NASA MODIS EVI via NASA GIBS WMTS)
function setupCarbonLayer() {
  // ใช้ WMTS CDN (/default/default/GoogleMapsCompatible_Level9) เพื่อความเร็วสูงและอัปเดตล่าสุดอัตโนมัติ
  carbonLayer = L.tileLayer(
    'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_EVI_8Day/default/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png',
    {
      attribution: '🛰️ NASA MODIS Terra EVI (Latest Rolling 8-Day) · earthdata.nasa.gov',
      opacity: 0.78,
      zIndex: 10,
      maxNativeZoom: 9,
      maxZoom: 19,
      tileSize: 256,
      bounds: L.latLngBounds([[5.5, 97.2], [20.6, 105.8]])
    }
  );

  const btn = document.getElementById('btnCarbonLayer');
  const legend = document.getElementById('carbonLegend');
  if (!btn) return;

  // ขอบเขตประเทศไทยจริงจาก OpenStreetMap (ลดรูปเพื่อความเร็ว ไม่ต้องรอ API)
  const worldRing = [[-85,-180],[-85,180],[85,180],[85,-180]];
  const thailandBorder = [
    [18.576,97.344],[18.267,97.502],[18.339,97.559],[18.288,97.639],[18.238,97.609],
    [18.162,97.676],[17.975,97.738],[17.879,97.672],[17.679,97.794],[17.385,98.11],
    [17.321,98.112],[17.227,98.244],[17.064,98.323],[17.053,98.413],[16.948,98.508],
    [16.937,98.483],[16.861,98.54],[16.88,98.509],[16.842,98.492],[16.814,98.547],
    [16.789,98.485],[16.73,98.463],[16.695,98.516],[16.646,98.511],[16.632,98.571],
    [16.559,98.577],[16.471,98.652],[16.272,98.675],[16.422,98.83],[16.387,98.918],
    [16.329,98.932],[16.22,98.852],[16.128,98.848],[16.105,98.805],[16.136,98.699],
    [16.044,98.628],[16.076,98.589],[16.045,98.563],[15.989,98.605],[15.877,98.611],
    [15.685,98.548],[15.471,98.585],[15.336,98.56],[15.389,98.5],[15.383,98.45],
    [15.335,98.39],[15.254,98.401],[15.314,98.298],[15.224,98.259],[15.234,98.198],
    [15.108,98.182],[15.044,98.231],[14.98,98.209],[14.814,98.254],[14.613,98.437],
    [14.531,98.462],[14.541,98.492],[14.322,98.602],[14.097,98.959],[13.946,99.021],
    [13.893,99.108],[13.773,99.121],[13.724,99.168],[13.262,99.212],[13.194,99.2],
    [13.195,99.123],[13.097,99.131],[13.073,99.1],[12.991,99.195],[12.928,99.162],
    [12.727,99.239],[12.581,99.44],[12.46,99.401],[12.274,99.484],[12.132,99.473],
    [12.145,99.571],[12.017,99.537],[11.993,99.592],[11.872,99.588],[11.823,99.665],
    [11.627,99.565],[11.615,99.468],[11.533,99.474],[11.461,99.394],[11.389,99.402],
    [11.316,99.312],[11.109,99.226],[10.956,99.08],[10.971,99.024],[10.857,99.011],
    [10.826,98.923],[10.684,98.783],[10.469,98.809],[9.94,98.565],[9.956,98.406],
    [9.643,98.23],[9.554,98.12],[9.526,97.98],[9.606,97.716],[9.56,97.686],
    [9.403,97.634],[9.249,97.717],[9.126,97.618],[8.959,97.635],[8.865,97.589],
    [8.751,97.461],[8.561,97.435],[8.406,97.468],[8.307,97.54],[8.274,97.638],
    [8.293,97.746],[8.386,97.853],[8.499,97.899],[8.628,97.857],[8.737,98.001],
    [8.853,98.021],[8.95,97.976],[9.027,98.022],[9.028,98.062],[8.498,98.009],
    [8.133,98.095],[8.038,98.065],[7.68,98.098],[7.587,98.161],[7.377,98.13],
    [7.272,98.252],[7.274,98.38],[7.356,98.485],[7.546,98.598],[7.466,98.687],
    [7.28,98.732],[7.216,98.861],[7.052,98.917],[6.995,99.052],[7.039,99.188],
    [6.876,99.302],[6.768,99.309],[6.76,99.113],[6.663,99.004],[6.487,98.959],
    [6.326,99.068],[6.273,99.32],[6.307,99.456],[6.484,99.509],[6.506,99.554],
    [6.478,99.651],[6.536,99.88],[6.426,99.997],[6.423,100.124],[6.579,100.157],
    [6.573,100.184],[6.694,100.172],[6.726,100.205],[6.693,100.229],[6.71,100.29],
    [6.664,100.328],[6.605,100.305],[6.54,100.366],[6.525,100.49],[6.443,100.652],
    [6.51,100.739],[6.458,100.753],[6.442,100.813],[6.232,100.854],[6.265,100.872],
    [6.243,100.945],[6.283,100.969],[6.247,101.015],[6.252,101.112],[6.193,101.127],
    [6.142,101.059],[6.107,101.127],[6.05,101.1],[5.977,101.124],[5.909,101.085],
    [5.913,101.026],[5.807,100.984],[5.72,101.083],[5.613,101.134],[5.699,101.251],
    [5.812,101.276],[5.808,101.346],[5.876,101.391],[5.87,101.486],[5.934,101.581],
    [5.875,101.659],[5.755,101.691],[5.797,101.754],[5.733,101.824],[5.789,101.836],
    [5.872,101.944],[5.991,101.948],[6.146,102.093],[6.225,102.08],[6.654,102.256],
    [7.435,102.19],[8.528,100.894],[9.658,100.295],[9.816,100.273],[10.026,100.179],
    [10.267,99.988],[10.588,99.629],[10.673,99.722],[10.739,99.738],[10.933,99.717],
    [11.048,99.774],[11.231,99.771],[11.403,99.816],[11.527,99.97],[11.713,100.041],
    [11.89,100.037],[12.136,100.223],[12.384,100.216],[12.392,100.774],[12.286,100.922],
    [12.281,101.022],[12.358,101.132],[12.436,101.164],[12.459,101.245],[12.34,101.322],
    [12.305,101.489],[12.216,101.599],[12.217,101.741],[12.278,101.833],[12.172,101.902],
    [12.131,102.04],[12.02,102.033],[11.861,102.1],[11.441,102.398],[11.346,102.562],
    [11.402,102.757],[11.655,102.914],[11.77,102.904],[11.856,102.833],[12.173,102.704],
    [12.364,102.726],[12.415,102.787],[12.611,102.645],[12.682,102.505],[12.784,102.536],
    [12.979,102.485],[13.002,102.53],[13.091,102.434],[13.277,102.349],[13.556,102.338],
    [13.565,102.527],[13.609,102.624],[13.665,102.551],[13.771,102.732],[13.933,102.783],
    [14.017,102.911],[14.195,102.939],[14.335,103.169],[14.352,103.38],[14.391,103.436],
    [14.365,103.468],[14.413,103.5],[14.434,103.578],[14.404,103.621],[14.44,103.657],
    [14.432,103.708],[14.38,103.709],[14.33,103.942],[14.378,104.108],[14.368,104.219],
    [14.409,104.275],[14.345,104.463],[14.376,104.499],[14.354,104.564],[14.423,104.641],
    [14.398,104.685],[14.434,104.711],[14.403,104.724],[14.437,104.806],[14.398,104.838],
    [14.38,104.994],[14.241,105.023],[14.21,105.082],[14.242,105.147],[14.346,105.176],
    [14.333,105.228],[14.416,105.429],[14.558,105.535],[14.696,105.515],[14.731,105.547],
    [14.799,105.511],[14.879,105.58],[14.95,105.552],[14.976,105.624],[15.131,105.467],
    [15.205,105.494],[15.271,105.591],[15.315,105.585],[15.35,105.468],[15.42,105.589],
    [15.663,105.635],[15.748,105.555],[15.754,105.438],[15.802,105.394],[15.922,105.342],
    [16.012,105.418],[16.103,105.047],[16.244,105.015],[16.529,104.744],[16.7,104.764],
    [17.008,104.73],[17.165,104.801],[17.395,104.8],[17.521,104.708],[17.652,104.472],
    [17.823,104.355],[17.858,104.279],[18.337,103.973],[18.284,103.858],[18.338,103.818],
    [18.343,103.697],[18.404,103.607],[18.449,103.408],[18.433,103.31],[18.361,103.243],
    [18.302,103.297],[18.254,103.166],[17.982,103.042],[18.005,102.954],[17.971,102.855],
    [17.87,102.688],[17.803,102.682],[17.843,102.589],[17.956,102.603],[17.984,102.431],
    [18.061,102.286],[18.204,102.163],[18.219,102.083],[18.031,101.907],[18.067,101.781],
    [17.912,101.724],[17.87,101.575],[17.785,101.574],[17.724,101.491],[17.761,101.482],
    [17.732,101.399],[17.718,101.431],[17.689,101.41],[17.651,101.306],[17.467,101.161],
    [17.571,100.968],[17.891,101.019],[17.951,101.117],[18.065,101.184],[18.124,101.161],
    [18.213,101.193],[18.259,101.144],[18.341,101.182],[18.381,101.085],[18.442,101.054],
    [18.689,101.273],[18.732,101.224],[18.889,101.246],[19.05,101.357],[19.125,101.257],
    [19.325,101.242],[19.398,101.187],[19.473,101.21],[19.47,101.266],[19.568,101.288],
    [19.604,101.244],[19.572,101.123],[19.629,101.035],[19.634,100.893],[19.487,100.771],
    [19.557,100.652],[19.499,100.58],[19.543,100.486],[19.753,100.404],[19.903,100.52],
    [20.168,100.578],[20.144,100.518],[20.199,100.456],[20.398,100.331],[20.386,100.25],
    [20.244,100.16],[20.263,100.096],[20.38,100.079],[20.465,99.96],[20.445,99.872],
    [20.337,99.81],[20.35,99.73],[20.316,99.681],[20.393,99.458],[20.206,99.564],
    [20.148,99.539],[20.086,99.401],[20.132,99.211],[20.102,99.077],[19.834,99.031],
    [19.769,98.954],[19.814,98.84],[19.753,98.779],[19.769,98.711],[19.716,98.59],
    [19.672,98.566],[19.718,98.509],[19.676,98.249],[19.76,98.184],[19.814,98.048],
    [19.644,98.038],[19.576,97.862],[19.501,97.888],[19.398,97.785],[19.293,97.843],
    [19.267,97.783],[19.216,97.845],[19.095,97.837],[19.073,97.769],[18.979,97.738],
    [18.947,97.668],[18.882,97.741],[18.579,97.769],[18.577,97.651],[18.491,97.534],
    [18.495,97.444],[18.567,97.403],[18.56,97.363],[18.599,97.362],[18.576,97.344]
  ];
  const maskLayer = L.polygon([worldRing, thailandBorder], {
    color: 'none',
    fillColor: '#09130c',
    fillOpacity: 0.88,
    interactive: false
  });

  btn.addEventListener('click', () => {
    carbonLayerActive = !carbonLayerActive;
    if (carbonLayerActive) {
      map.addLayer(carbonLayer);
      map.addLayer(maskLayer);
      maskLayer.bringToBack();
      btn.classList.add('active');
      btn.innerHTML = '<span>🌿</span> ซ่อนแถบคาร์บอน';
      if (legend) legend.style.display = 'block';
    } else {
      map.removeLayer(carbonLayer);
      map.removeLayer(maskLayer);
      btn.classList.remove('active');
      btn.innerHTML = '<span>🌿</span> แถบสีคาร์บอน';
      if (legend) legend.style.display = 'none';
    }
  });
}

// 2. เครื่องมือวาดแปลงนา
function setupDrawingTools() {
  const drawControl = new L.Control.Draw({
    position: 'topleft',
    draw: {
      polygon: {
        allowIntersection: false,
        showArea: true,
        shapeOptions: {
          color: '#10b981',
          fillColor: '#10b981',
          fillOpacity: 0.35,
          weight: 3
        }
      },
      circle: {
        shapeOptions: {
          color: '#0284c7',
          fillColor: '#0284c7',
          fillOpacity: 0.35,
          weight: 3
        }
      },
      rectangle: {
        shapeOptions: {
          color: '#f59e0b',
          fillColor: '#f59e0b',
          fillOpacity: 0.35,
          weight: 3
        }
      },
      circlemarker: false,
      marker: false,
      polyline: false
    },
    edit: {
      featureGroup: drawnItems,
      remove: true
    }
  });
  map.addControl(drawControl);

  map.on(L.Draw.Event.CREATED, (event) => {
    drawnItems.clearLayers();
    const layer = event.layer;
    drawnItems.addLayer(layer);
    currentLayer = layer;
    analyzePlot(layer);
  });

  map.on(L.Draw.Event.EDITED, () => {
    if (currentLayer) analyzePlot(currentLayer);
  });

  map.on(L.Draw.Event.DELETED, () => {
    resetToPromptState();
  });
}

// 3. โหลดแปลงตัวอย่าง
function loadSamplePlot(index = 0) {
  const plot = SAMPLE_PLOTS[index % SAMPLE_PLOTS.length];
  drawnItems.clearLayers();

  const samplePoly = L.polygon(plot.polygonCoords, {
    color: '#10b981',
    fillColor: '#10b981',
    fillOpacity: 0.38,
    weight: 3
  });
  drawnItems.addLayer(samplePoly);
  currentLayer = samplePoly;
  map.fitBounds(samplePoly.getBounds(), { padding: [50, 50], maxZoom: 16 });
  analyzePlot(samplePoly, plot.name);
}

// 4. วิเคราะห์แปลงนา (ตรวจสอบพื้นที่จริง + สภาพอากาศจริง + คำนวณคาร์บอน IPCC)
async function analyzePlot(layer, customPlotName = null) {
  let sqMeters = 0;
  let centerLat = 0;
  let centerLng = 0;

  if (layer instanceof L.Polygon || layer instanceof L.Rectangle) {
    const latlngs = layer.getLatLngs()[0];
    sqMeters = SekModels.computePolygonArea(latlngs);
    const bounds = layer.getBounds();
    const center = bounds.getCenter();
    centerLat = center.lat;
    centerLng = center.lng;
  } else if (layer instanceof L.Circle) {
    const radius = layer.getRadius();
    sqMeters = Math.PI * radius * radius;
    const center = layer.getLatLng();
    centerLat = center.lat;
    centerLng = center.lng;
  }

  currentAreaStats = SekModels.calculateThaiArea(sqMeters);

  // ซ่อนแถบคำแนะนำ
  const hintBox = document.getElementById("drawHintBox");
  if (hintBox) hintBox.style.display = "none";

  // อัปเดตข้อมูลขนาดแปลง
  document.getElementById("plotTitle").innerText = customPlotName || `แปลงนาพิกัด [${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}]`;
  document.getElementById("plotAreaText").innerText = currentAreaStats.formattedText;
  document.getElementById("plotSqMetersText").innerText = `(${currentAreaStats.sqMeters.toLocaleString()} ตร.ม.)`;

  renderValidationLoading();

  // 4.1 ตรวจสอบความถูกต้องของพื้นที่ (Land Validation)
  const plotBounds = typeof layer.getBounds === 'function' ? layer.getBounds() : null;
  currentValidation = await SekModels.validateLandUse(centerLat, centerLng, sqMeters, plotBounds);
  renderValidationBanner(currentValidation);

  // 4.2 กรณีไม่ใช่แปลงนา (บ้านเรือนหรือแหล่งน้ำ)
  if (!currentValidation.isValidRiceField) {
    if (layer && typeof layer.setStyle === 'function') {
      const alertColor = currentValidation.landType === 'water' ? '#0284c7' : '#ef4444';
      layer.setStyle({ color: alertColor, fillColor: alertColor, fillOpacity: 0.45, weight: 3 });
    }
    renderInvalidPlotState(currentValidation);
    return;
  }

  // 4.3 กรณีผ่านการตรวจสอบ (แปลงนาถูกต้อง)
  if (layer && typeof layer.setStyle === 'function') {
    layer.setStyle({ color: '#10b981', fillColor: '#10b981', fillOpacity: 0.35, weight: 3 });
  }

  // 4.4 ดึงข้อมูลสภาพอากาศและพยากรณ์อากาศ 7 วันจริงของพิกัดนี้
  currentWeatherData = await SekModels.fetchWeatherForecast(centerLat, centerLng);

  // 4.5 คำนวณคาร์บอนตามสมการมาตรฐาน IPCC Tier-2 และผลประโยชน์ทางการเงิน
  const carbonStats = SekModels.calculateCarbonEmissions(currentAreaStats.raiDecimal, isAwdActive, currentWeatherData);
  const financialStats = SekModels.calculateFinancialBenefits(currentAreaStats.raiDecimal, isAwdActive, carbonStats);
  const climateAlerts = SekModels.evaluateRisks(currentWeatherData);

  // 4.6 อัปเดต UI
  updateSummaryKPIs(carbonStats, financialStats);
  renderCarbonTab(carbonStats);
  renderWealthTab(financialStats, carbonStats);
  renderClimateTab(climateAlerts);
  renderWeatherForecastStrip(currentWeatherData);

  // แสดงปุ่มดูผลลัพธ์บนมือถือ
  const mBtnResult = document.getElementById("mBtnViewResult");
  if (mBtnResult && window.innerWidth <= 900) {
    mBtnResult.style.display = "block";
  }
}

// 5. แถบแสดงผลการตรวจสอบพื้นที่
function renderValidationLoading() {
  const container = document.getElementById("validationBanner");
  if (!container) return;
  container.className = "validation-card loading";
  container.innerHTML = `
    <div class="val-icon spin">🛰️</div>
    <div class="val-content">
      <h4>กำลังตรวจสอบโครงสร้างพื้นที่ด้วยดาวเทียม...</h4>
      <p>คัดกรองสิ่งปลูกสร้าง แหล่งน้ำ และยืนยันความถูกต้องของแปลงเกษตร</p>
    </div>
  `;
}

function renderValidationBanner(val) {
  const container = document.getElementById("validationBanner");
  if (!container) return;

  container.className = `validation-card ${val.severity}`;
  const icon = val.severity === "success" ? "✅" : (val.landType === "water" ? "🌊" : "⚠️");

  container.innerHTML = `
    <div class="val-icon">${icon}</div>
    <div class="val-content">
      <h4>${val.title}</h4>
      <p>${val.message}</p>
      <div class="val-tag">${val.details}</div>
    </div>
  `;
}

function renderInvalidPlotState(val) {
  document.getElementById("kpiCarbonVal").innerText = "ระงับการคำนวณ";
  document.getElementById("kpiCarbonSub").innerText = "ไม่ใช่แปลงนาข้าว";
  document.getElementById("kpiReducedVal").innerText = "--%";
  document.getElementById("kpiReducedSub").innerText = "ระงับการคำนวณ";
  document.getElementById("kpiBenefitVal").innerText = "฿0";
  document.getElementById("kpiBenefitSub").innerText = val.title;
  document.getElementById("kpiStatusVal").innerText = val.title;
  document.getElementById("kpiStatusSub").innerText = "กรุณาวงเลือกเฉพาะพื้นที่ทำนา";

  document.getElementById("totalWealthVal").innerText = "฿0";
  document.getElementById("fuelSavingsVal").innerText = "+฿0";
  document.getElementById("carbonCreditVal").innerText = "+฿0";
  document.getElementById("ricePremiumVal").innerText = "+฿0";
  document.getElementById("carbonCreditTonsText").innerText = "0 ตัน";
  document.getElementById("yieldTonsText").innerText = "-- ตัน";

  document.getElementById("carbonBreakdownBox").innerHTML = `
    <div class="alert-box-danger">
      <h4 style="color: #ef4444; margin-bottom: 6px;">🚫 ระบบระงับการประเมินคาร์บอน</h4>
      <p style="font-size: 0.85rem; color: #94a3b8; line-height: 1.5;">
        ${val.message}<br>
        <strong>คำแนะนำ:</strong> กรุณาวงเลือกเฉพาะพื้นที่คันนาหรือแปลงเพาะปลูกข้าวที่แท้จริง
      </p>
    </div>
  `;
}

// 6. อัปเดตตัวเลข Quick KPIs 4 ช่อง
function updateSummaryKPIs(carbon, finance) {
  document.getElementById("kpiStatusVal").innerText = isAwdActive ? "เปียกสลับแห้ง (AWD) 🟢" : "ขังน้ำต่อเนื่อง 🔴";
  document.getElementById("kpiStatusSub").innerText = isAwdActive ? `ลดมีเทน ${carbon.reductionPercent}% ดินได้รับออกซิเจน` : "ดินขาดออกซิเจน เกิดก๊าซมีเทนสูง";

  document.getElementById("kpiReducedVal").innerText = isAwdActive ? `-${carbon.reductionPercent}%` : "0%";
  document.getElementById("kpiReducedSub").innerText = isAwdActive ? `ลดได้ ${carbon.carbonReducedTon} ตัน CO₂-eq` : "ปล่อยคาร์บอนเต็มพิกัด";

  document.getElementById("kpiCarbonVal").innerText = `${carbon.co2EqTonTotal} ตัน`;
  document.getElementById("kpiCarbonSub").innerText = `CO₂-eq รวม (${carbon.co2EqPerRai} kg/ไร่)`;

  document.getElementById("kpiBenefitVal").innerText = `฿${finance.totalBenefit.toLocaleString()}`;
  document.getElementById("kpiBenefitSub").innerText = `ต่อรอบปลูก (${currentAreaStats.raiDecimal} ไร่)`;
}

// 7. แท็บ 1: การจัดการน้ำและคาร์บอน (IPCC Tier-2)
function renderCarbonTab(carbon) {
  const container = document.getElementById("carbonBreakdownBox");
  container.innerHTML = `
    <div class="carbon-display-card ${isAwdActive ? 'green' : 'amber'}">
      <div class="carbon-display-header">
        <div>
          <span style="font-size: 0.78rem; color: #cbd5e1;">การปล่อยก๊าซเรือนกระจกสะสม (IPCC Tier-2)</span>
          <div class="carbon-big-val">${carbon.co2EqTonTotal} <span style="font-size: 1rem; font-weight: 500;">ตัน CO₂-eq</span></div>
        </div>
        <div class="carbon-badge ${isAwdActive ? '' : 'warn'}">
          ${isAwdActive ? `🌱 ลดได้ ${carbon.reductionPercent}%` : '⚠️ ปล่อยเต็มเกณฑ์'}
        </div>
      </div>
      <div class="carbon-hero-meter">
        <div class="carbon-meter-fill" style="width: ${isAwdActive ? (100 - carbon.reductionPercent) : 100}%;"></div>
      </div>
      <div class="carbon-hero-sub">
        <span>มีเทนที่ปล่อย: ${carbon.methaneEmissionKg} kg CH₄</span>
        <span>กรณีขังน้ำปกติ: ${carbon.co2BaselineTon} ตัน CO₂-eq</span>
      </div>
    </div>

    <!-- ตารางการจัดการน้ำแนะนำ (AWD Protocol) -->
    <div class="info-section" style="margin-top: 10px;">
      <div class="info-section-title">
        <span>💧 ตารางการจัดการน้ำแนะนำ (AWD Protocol)</span>
        <span class="status-pill green">มาตรฐานกรมการข้าว</span>
      </div>
      <div class="awd-schedule-list">
        <div class="protocol-item">
          <div class="protocol-badge">1 - 15 วัน</div>
          <div class="protocol-text">
            <strong>ระยะปักดำ / หว่าน:</strong> ขังน้ำตื้น 3-5 ซม. เพื่อคุมวัชพืชและให้ต้นกล้าตั้งตัว
          </div>
        </div>
        <div class="protocol-item highlight">
          <div class="protocol-badge">16 - 35 วัน</div>
          <div class="protocol-text">
            <strong>ระยะแตกกอ (เริ่มเปียกสลับแห้ง):</strong> ปล่อยน้ำแห้งจนผิวดินแตกระแหง 5-7 วัน รากจะหยั่งลึก ลดมีเทนทันที!
          </div>
        </div>
        <div class="protocol-item">
          <div class="protocol-badge">36 - 65 วัน</div>
          <div class="protocol-text">
            <strong>ระยะตั้งท้อง:</strong> หล่อน้ำ 5-7 ซม. ห้ามขาดน้ำเด็ดขาดเพราะข้าวต้องการสร้างรวง
          </div>
        </div>
        <div class="protocol-item">
          <div class="protocol-badge">66 วัน - เกี่ยว</div>
          <div class="protocol-text">
            <strong>ระยะน้ำนมถึงสุกแก่:</strong> ปล่อยน้ำแห้งสนิทก่อนเกี่ยว 10-15 วัน เพื่อให้ดินแน่นและเก็บเกี่ยวง่าย
          </div>
        </div>
      </div>
    </div>
  `;
}

// 8. แท็บ 2: เครื่องคำนวณผลประโยชน์ทางการเงิน (Wealth & Financial Savings)
function renderWealthTab(finance, carbon) {
  document.getElementById("totalWealthVal").innerText = `฿${finance.totalBenefit.toLocaleString()}`;
  document.getElementById("fuelSavingsVal").innerText = `+฿${finance.fuelSavings.toLocaleString()}`;
  document.getElementById("carbonCreditVal").innerText = `+฿${finance.carbonCreditRevenue.toLocaleString()}`;
  document.getElementById("ricePremiumVal").innerText = `+฿${finance.ricePremiumBonus.toLocaleString()}`;
  document.getElementById("carbonCreditTonsText").innerText = `${carbon.carbonReducedTon} ตัน CO₂-eq`;
  document.getElementById("yieldTonsText").innerText = `${finance.expectedYieldTons} ตันข้าวเปลือก`;
}

// 9. แท็บ 3: เตือนภัยสภาพอากาศ
function renderClimateTab(alerts) {
  const container = document.getElementById("climateAlertsList");
  container.innerHTML = "";
  alerts.forEach(item => {
    const card = document.createElement("div");
    card.className = `climate-alert ${item.level}`;
    card.innerHTML = `
      <div class="alert-heading">${item.title}</div>
      <div class="alert-body">${item.desc}</div>
      <div class="alert-action">
        <span>💡 คำแนะนำ:</span> ${item.action}
      </div>
    `;
    container.appendChild(card);
  });
}

// 10. พยากรณ์อากาศ 7 วันจริง
function renderWeatherForecastStrip(weather) {
  const strip = document.getElementById("weatherStrip");
  strip.innerHTML = "";

  weather.time.forEach((dateStr, idx) => {
    const d = new Date(dateStr);
    const dayName = d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric' });
    const maxT = Math.round(weather.temperature_2m_max[idx]);
    const minT = Math.round(weather.temperature_2m_min[idx]);
    const rain = weather.precipitation_sum[idx];

    let icon = "☀️";
    if (rain > 10) icon = "⛈️";
    else if (rain > 1) icon = "🌦️";
    else if (maxT > 35) icon = "🔥";

    const item = document.createElement("div");
    item.className = "weather-tile";
    item.innerHTML = `
      <div class="tile-date">${dayName}</div>
      <div class="tile-icon">${icon}</div>
      <div class="tile-temp">${maxT}° / <span style="opacity: 0.6;">${minT}°</span></div>
      <div class="tile-rain">${rain > 0 ? rain.toFixed(1) + ' mm' : 'ไม่มีฝน'}</div>
    `;
    strip.appendChild(item);
  });
}

// 11. Event Listeners
function setupUIEventListeners() {
  // สวิตช์เปียกสลับแห้ง (AWD Switch)
  const awdToggle = document.getElementById("awdToggleCheckbox");
  if (awdToggle) {
    awdToggle.addEventListener("change", (e) => {
      isAwdActive = e.target.checked;
      if (currentLayer && currentValidation && currentValidation.isValidRiceField) {
        const carbon = SekModels.calculateCarbonEmissions(currentAreaStats.raiDecimal, isAwdActive, currentWeatherData);
        const finance = SekModels.calculateFinancialBenefits(currentAreaStats.raiDecimal, isAwdActive, carbon);
        updateSummaryKPIs(carbon, finance);
        renderCarbonTab(carbon);
        renderWealthTab(finance, carbon);
      }
    });
  }

  // ปุ่มสลับมุมมองมือถือ (Mobile view switcher: แผนที่ vs ข้อมูลแปลง)
  const mBtnMap = document.getElementById("mBtnMap");
  const mBtnPanel = document.getElementById("mBtnPanel");
  const mBtnResult = document.getElementById("mBtnViewResult");

  if (mBtnMap && mBtnPanel) {
    mBtnMap.addEventListener("click", () => {
      document.body.classList.remove("show-panel-only");
      document.body.classList.add("show-map-only");
      mBtnMap.classList.add("active");
      mBtnPanel.classList.remove("active");
      if (currentAreaStats && mBtnResult) {
        mBtnResult.style.display = "block";
      }
      setTimeout(() => { map.invalidateSize(); }, 200);
    });
    mBtnPanel.addEventListener("click", () => {
      document.body.classList.remove("show-map-only");
      document.body.classList.add("show-panel-only");
      mBtnPanel.classList.add("active");
      mBtnMap.classList.remove("active");
      if (mBtnResult) mBtnResult.style.display = "none";
    });
  }

  if (mBtnResult && mBtnPanel) {
    mBtnResult.addEventListener("click", () => {
      mBtnPanel.click();
    });
  }

  // แท็บสลับหน้าจอใน Side Panel
  document.querySelectorAll(".tab-nav-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      document.querySelectorAll(".tab-nav-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach(tc => tc.classList.remove("active"));

      const target = e.currentTarget;
      target.classList.add("active");
      const tabId = target.dataset.tab;
      document.getElementById(tabId)?.classList.add("active");
    });
  });

  // ปุ่มเครื่องมือวาด
  document.getElementById("btnDrawPlot")?.addEventListener("click", () => {
    new L.Draw.Polygon(map, {
      shapeOptions: { color: '#10b981', fillColor: '#10b981', fillOpacity: 0.35, weight: 3 }
    }).enable();
  });

  document.getElementById("btnDrawCircle")?.addEventListener("click", () => {
    new L.Draw.Circle(map, {
      shapeOptions: { color: '#0284c7', fillColor: '#0284c7', fillOpacity: 0.35, weight: 3 }
    }).enable();
  });

  // ปุ่มสลับแปลงตัวอย่าง
  document.getElementById("btnSamplePlot")?.addEventListener("click", () => {
    samplePlotIndex++;
    loadSamplePlot(samplePlotIndex);
  });

  // ปุ่มรีเซ็ตมุมมองประเทศไทย
  document.getElementById("btnResetView")?.addEventListener("click", () => {
    map.setView([13.1, 101.2], 6);
  });
}

function resetToPromptState() {
  currentLayer = null;
  currentAreaStats = null;
  currentWeatherData = null;
  currentValidation = null;

  const hintBox = document.getElementById("drawHintBox");
  if (hintBox) hintBox.style.display = "flex";
  const mBtnResult = document.getElementById("mBtnViewResult");
  if (mBtnResult) mBtnResult.style.display = "none";

  document.getElementById("plotTitle").innerText = "ยังไม่ได้เลือกแปลงนา";
  document.getElementById("plotAreaText").innerText = "กรุณาวาดเลือกพื้นที่บนแผนที่ประเทศไทย";
  document.getElementById("plotSqMetersText").innerText = "";

  renderValidationBanner({
    isValidRiceField: false,
    severity: "warning",
    title: "📍 รอการเลือกพื้นที่",
    message: "กรุณาคลิกเครื่องมือ 'วาดแปลงนา' หรือ 'วงเลือกพื้นที่' บนแผนที่ประเทศไทย",
    details: "หรือกด 'สลับแปลงตัวอย่าง' เพื่อดูตัวอย่างการคำนวณ"
  });

  document.getElementById("kpiStatusVal").innerText = "รอเลือกแปลง";
  document.getElementById("kpiStatusSub").innerText = "วาดแปลงบนแผนที่ก่อน";
  document.getElementById("kpiReducedVal").innerText = "--%";
  document.getElementById("kpiReducedSub").innerText = "เทียบกรณีขังน้ำปกติ";
  document.getElementById("kpiCarbonVal").innerText = "-- ตัน";
  document.getElementById("kpiCarbonSub").innerText = "CO₂-eq / ฤดูกาล";
  document.getElementById("kpiBenefitVal").innerText = "฿--";
  document.getElementById("kpiBenefitSub").innerText = "ประหยัด + โบนัสขาย";

  const breakdown = document.getElementById("carbonBreakdownBox");
  if (breakdown) {
    breakdown.innerHTML = `
      <div class="info-section" style="text-align: center; padding: 20px 14px; color: #cbd5e1;">
        <div style="font-size: 28px; margin-bottom: 8px;">🗺️</div>
        <h4 style="color: #ffffff; margin-bottom: 6px;">เริ่มต้นด้วยการเลือกแปลงนา</h4>
        <p style="font-size: 0.82rem; color: #94a3b8; line-height: 1.5;">
          กดปุ่ม <strong style="color: #34d399;">✏️ วาดแปลงนา</strong> หรือ <strong style="color: #38bdf8;">⭕ วงเลือกพื้นที่</strong> บนแผนที่<br>
          เพื่อวัดขนาดไร่ คำนวณคาร์บอน (IPCC) และดูพยากรณ์อากาศ 7 วันของแปลงนั้นจริง
        </p>
      </div>
    `;
  }

  document.getElementById("totalWealthVal").innerText = "฿0";
  document.getElementById("fuelSavingsVal").innerText = "+฿0";
  document.getElementById("carbonCreditVal").innerText = "+฿0";
  document.getElementById("ricePremiumVal").innerText = "+฿0";
  document.getElementById("carbonCreditTonsText").innerText = "0 ตัน";
  document.getElementById("yieldTonsText").innerText = "-- ตัน";

  const weatherStrip = document.getElementById("weatherStrip");
  if (weatherStrip) {
    weatherStrip.innerHTML = `<p style="font-size: 0.8rem; color: #94a3b8;">กรุณาเลือกแปลงนาบนแผนที่เพื่อดึงพยากรณ์อากาศ 7 วันตามพิกัดจริง</p>`;
  }
  const climateAlerts = document.getElementById("climateAlertsList");
  if (climateAlerts) {
    climateAlerts.innerHTML = `<p style="font-size: 0.8rem; color: #94a3b8;">รอพิกัดแปลงนาเพื่อวิเคราะห์ความเสี่ยงโรคไหม้ พายุ และคลื่นความร้อน</p>`;
  }
}
