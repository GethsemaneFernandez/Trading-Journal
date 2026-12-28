(function (window) {
  'use strict';
  var R = window.React;
  if (!R) return;

  var h = R.createElement;
  var useState = R.useState;
  var useEffect = R.useEffect;
  var useRef = R.useRef;

  var MODEL_URL = 'models/ford-truck.glb';
  var VIEWER_SCRIPT_URL = 'https://unpkg.com/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
  var viewerLoadPromise = null;

  function loadModelViewerScript() {
    if (window.customElements && window.customElements.get('model-viewer')) {
      return Promise.resolve();
    }
    if (viewerLoadPromise) return viewerLoadPromise;

    viewerLoadPromise = new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-model-viewer="true"]');
      if (existing) {
        existing.addEventListener('load', function () { resolve(); });
        existing.addEventListener('error', function () {
          viewerLoadPromise = null;
          reject(new Error('Failed to load 3D viewer script.'));
        });
        return;
      }
      var script = document.createElement('script');
      script.type = 'module';
      script.src = VIEWER_SCRIPT_URL;
      script.setAttribute('data-model-viewer', 'true');
      script.onload = function () { resolve(); };
      script.onerror = function () {
        viewerLoadPromise = null;
        reject(new Error('Failed to load @google/model-viewer from unpkg.com.'));
      };
      document.head.appendChild(script);
    });
    return viewerLoadPromise;
  }

  function TruckViewer3D() {
    var _rs = useState('loading'); var status = _rs[0]; var setStatus = _rs[1];
    var _er = useState(''); var errMsg = _er[0]; var setErrMsg = _er[1];
    var _ar = useState(true); var autoRotate = _ar[0]; var setAutoRotate = _ar[1];
    var mvRef = useRef(null);

    useEffect(function () {
      var cancelled = false;
      loadModelViewerScript()
        .then(function () {
          if (!cancelled) setStatus('ready');
        })
        .catch(function (err) {
          if (!cancelled) {
            setErrMsg(err && err.message ? err.message : 'Unable to initialize 3D viewer.');
            setStatus('error');
          }
        });
      return function () { cancelled = true; };
    }, []);

    useEffect(function () {
      var el = mvRef.current;
      if (!el || status !== 'ready') return;

      function onLoad() {
        setStatus('loaded');
      }
      function onError() {
        setErrMsg('Failed to load 3D asset: ' + MODEL_URL);
        setStatus('error');
      }

      el.addEventListener('load', onLoad);
      el.addEventListener('error', onError);
      return function () {
        el.removeEventListener('load', onLoad);
        el.removeEventListener('error', onError);
      };
    }, [status]);

    function handleResetView() {
      var el = mvRef.current;
      if (!el) return;
      el.cameraOrbit = 'auto auto auto';
      el.cameraTarget = 'auto auto auto';
      if (typeof el.resetTurntableRotation === 'function') {
        el.resetTurntableRotation(0);
      }
      if (typeof el.jumpCameraToGoal === 'function') {
        el.jumpCameraToGoal();
      }
    }

    var modelProps = {
      ref: mvRef,
      src: MODEL_URL,
      alt: 'Ford truck 3D model',
      'camera-controls': true,
      'shadow-intensity': '1',
      exposure: '1',
      style: {
        width: '100%',
        height: '100%',
        backgroundColor: '#0f1117',
        display: 'block'
      }
    };
    if (autoRotate) modelProps['auto-rotate'] = true;

    return h('div', {
      style: {
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0f1117',
        padding: 'var(--pad)',
        gap: 'var(--gap)',
        overflow: 'hidden'
      }
    },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          gap: 10,
          flexWrap: 'wrap'
        }
      },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          h('span', { className: 'sec-hd tm', style: { fontSize: 12 } }, '3D Asset Viewer'),
          h('span', { className: 'mono tf', style: { fontSize: 10 } }, 'Ford truck (.glb)')
        ),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('button', {
            type: 'button',
            id: 'viewer3d-autorotate-btn',
            className: 'btn',
            onClick: function () { setAutoRotate(function (v) { return !v; }); },
            style: {
              padding: '6px 12px',
              fontSize: 11,
              fontWeight: 600,
              background: autoRotate ? 'rgba(59,130,246,0.18)' : 'rgba(255,255,255,0.06)',
              border: autoRotate ? '1px solid rgba(96,165,250,0.45)' : '1px solid rgba(255,255,255,0.12)',
              color: autoRotate ? '#c7e2f7' : '#94a3b8'
            }
          }, autoRotate ? 'Auto-Rotate: ON' : 'Auto-Rotate: OFF'),
          h('button', {
            type: 'button',
            id: 'viewer3d-reset-btn',
            className: 'btn',
            onClick: handleResetView,
            style: {
              padding: '6px 12px',
              fontSize: 11,
              fontWeight: 600,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#e2e8f0'
            }
          }, 'Reset View')
        )
      ),
      h('div', {
        className: 'glass',
        style: {
          flex: 1,
          minHeight: 0,
          position: 'relative',
          overflow: 'hidden',
          background: '#0f1117',
          border: '1px solid rgba(199,226,247,0.12)',
          borderRadius: 12
        }
      },
        status === 'error'
          ? h('div', {
              role: 'alert',
              style: {
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: 24,
                textAlign: 'center',
                color: '#f43f5e'
              }
            },
              h('div', { style: { fontSize: 14, fontWeight: 700 } }, '3D Model Unavailable'),
              h('div', { className: 'mono', style: { fontSize: 11, color: '#94a3b8' } }, errMsg || 'Unknown error loading GLB asset.')
            )
          : h(R.Fragment, null,
              status !== 'loading' && h('model-viewer', modelProps),
              status !== 'loaded' && h('div', {
                style: {
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(15,17,23,0.82)',
                  color: '#c7e2f7',
                  fontSize: 12,
                  pointerEvents: 'none'
                }
              }, 'Loading Ford truck 3D model…')
            )
      )
    );
  }

  window.TruckViewer3D = TruckViewer3D;
})(window);
