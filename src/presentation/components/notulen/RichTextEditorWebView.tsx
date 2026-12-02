import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { colors } from '../../../core/theme/colors';

const ImperativeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<{ injectJavaScript: (script: string) => void }> }
>;

export interface EditorActiveState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  blockquote: boolean;
  block: string;
  activeZone: 'notulensi' | 'kesimpulan';
  hasSelectedImage: boolean;
  selectedImageWidth: string;
}

export interface RichTextEditorHandle {
  execCommand: (command: string, value?: string) => void;
  insertImage: (url: string, alt?: string) => void;
  insertTable: (rows?: number, cols?: number) => void;
  resizeSelectedImage: (width: string) => void;
  deleteSelectedImage: () => void;
  setContent: (notulensiHtml: string, kesimpulanHtml: string) => void;
}

interface RichTextEditorWebViewProps {
  initialNotulensi: string;
  initialKesimpulan: string;
  baseOrigin: string;
  onChange: (payload: { notulensi: string; kesimpulan: string }) => void;
  onActiveStateChange?: (state: EditorActiveState) => void;
}

function buildEditorHtml(initialNotulensi: string, initialKesimpulan: string, baseOrigin: string): string {
  const safeN = JSON.stringify(initialNotulensi || '');
  const safeK = JSON.stringify(initialKesimpulan || '');
  const safeOrigin = JSON.stringify(baseOrigin || '');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0;
    padding: 0;
    background: #F8FAFC;
    color: #0F172A;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 14px;
    line-height: 1.55;
  }
  .editor-canvas {
    padding: 12px 12px 28px 12px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .section-card {
    background: #FFFFFF;
    border: 1px solid #CBD5E1;
    border-radius: 10px;
    overflow: hidden;
  }
  .section-card.is-focused {
    border-color: #0F172A;
    box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.08);
  }
  .section-header {
    background: #F1F5F9;
    border-bottom: 1px solid #E2E8F0;
    padding: 8px 12px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    color: #334155;
  }
  .editable-zone {
    padding: 12px;
    min-height: 170px;
    outline: none;
    word-break: break-word;
    overflow-wrap: break-word;
  }
  #kesimpulan-editor {
    min-height: 115px;
  }
  .editable-zone:empty::before {
    content: attr(data-placeholder);
    color: #94A3B8;
    font-style: italic;
    pointer-events: none;
  }
  .editable-zone p { margin: 0 0 8px 0; }
  .editable-zone p:last-child { margin-bottom: 0; }
  .editable-zone h2 { font-size: 17px; font-weight: 700; margin: 10px 0 6px 0; color: #0F172A; }
  .editable-zone h3 { font-size: 15px; font-weight: 700; margin: 8px 0 4px 0; color: #1E293B; }
  .editable-zone h4 { font-size: 14px; font-weight: 700; margin: 6px 0 4px 0; color: #334155; }
  .editable-zone ul { margin: 6px 0 8px 20px; padding: 0; list-style-type: disc; }
  .editable-zone ol { margin: 6px 0 8px 20px; padding: 0; list-style-type: decimal; }
  .editable-zone li { margin-bottom: 3px; }
  .editable-zone blockquote {
    margin: 6px 0 8px 0;
    padding: 6px 10px;
    border-left: 3px solid #64748B;
    background: #F8FAFC;
    color: #334155;
    font-style: italic;
  }
  .editable-zone table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 13px;
  }
  .editable-zone th, .editable-zone td {
    border: 1px solid #334155;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  .editable-zone th {
    background: #F1F5F9;
    font-weight: 700;
  }
  .editable-zone img {
    max-width: 100%;
    height: auto;
    display: block;
    margin: 8px auto;
    border-radius: 4px;
    cursor: pointer;
  }
  .editable-zone img.is-selected-image {
    outline: 2.5px solid #1E3A8A;
    outline-offset: 2px;
  }
</style>
</head>
<body>
  <div class="editor-canvas">
    <div class="section-card is-focused" id="card-notulensi">
      <div class="section-header">I.A. Notulensi Jalannya Rapat</div>
      <div id="notulensi-editor" class="editable-zone" contenteditable="true" data-zone="notulensi" data-placeholder="Ketik jalannya rapat, poin pembahasan, atau sisipkan gambar/tabel di sini..."></div>
    </div>
    <div class="section-card" id="card-kesimpulan">
      <div class="section-header">I.B. Kesimpulan &amp; Tindak Lanjut</div>
      <div id="kesimpulan-editor" class="editable-zone" contenteditable="true" data-zone="kesimpulan" data-placeholder="Ketik kesimpulan rapat dan rencana tindak lanjut..."></div>
    </div>
  </div>
<script>
(function () {
  var BASE_ORIGIN = ${safeOrigin};
  var nEl = document.getElementById('notulensi-editor');
  var kEl = document.getElementById('kesimpulan-editor');
  var cardN = document.getElementById('card-notulensi');
  var cardK = document.getElementById('card-kesimpulan');

  var activeEl = nEl;
  var savedRange = null;
  var selectedImg = null;
  var changeTimer = null;

  nEl.innerHTML = ${safeN};
  kEl.innerHTML = ${safeK};

  function postToRN(payload) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function clearSelectedImg() {
    document.querySelectorAll('.editable-zone img.is-selected-image').forEach(function (img) {
      img.classList.remove('is-selected-image');
    });
    selectedImg = null;
  }

  function serializeZone(el) {
    var clone = el.cloneNode(true);
    clone.querySelectorAll('img.is-selected-image').forEach(function (img) {
      img.classList.remove('is-selected-image');
      if (!img.getAttribute('class')) img.removeAttribute('class');
    });
    if (BASE_ORIGIN) {
      clone.querySelectorAll('img[src]').forEach(function (img) {
        var src = img.getAttribute('src') || '';
        if (src.indexOf(BASE_ORIGIN + '/storage/') === 0) {
          img.setAttribute('src', src.slice(BASE_ORIGIN.length));
        }
      });
    }
    var html = clone.innerHTML.trim();
    if (!html || html === '<br>' || html === '<p><br></p>') return '';
    return html;
  }

  function emitChangeNow() {
    clearTimeout(changeTimer);
    postToRN({
      type: 'CHANGE',
      notulensi: serializeZone(nEl),
      kesimpulan: serializeZone(kEl)
    });
  }

  function scheduleChange() {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(emitChangeNow, 140);
  }

  function saveSelection() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    var range = sel.getRangeAt(0);
    if (nEl.contains(range.startContainer)) {
      activeEl = nEl;
      savedRange = range.cloneRange();
    } else if (kEl.contains(range.startContainer)) {
      activeEl = kEl;
      savedRange = range.cloneRange();
    }
  }

  function restoreSelection() {
    var target = activeEl || nEl;
    target.focus();
    if (savedRange && target.contains(savedRange.startContainer)) {
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  function emitActiveState() {
    var block = '';
    try { block = (document.queryCommandValue('formatBlock') || '').toLowerCase(); } catch (e) {}
    var state = {
      type: 'ACTIVE_STATE',
      bold: false,
      italic: false,
      underline: false,
      unorderedList: false,
      orderedList: false,
      blockquote: block === 'blockquote',
      block: block || 'p',
      activeZone: activeEl === kEl ? 'kesimpulan' : 'notulensi',
      hasSelectedImage: Boolean(selectedImg && document.body.contains(selectedImg)),
      selectedImageWidth: selectedImg ? (selectedImg.style.width || '') : ''
    };
    try {
      state.bold = Boolean(document.queryCommandState('bold'));
      state.italic = Boolean(document.queryCommandState('italic'));
      state.underline = Boolean(document.queryCommandState('underline'));
      state.unorderedList = Boolean(document.queryCommandState('insertUnorderedList'));
      state.orderedList = Boolean(document.queryCommandState('insertOrderedList'));
    } catch (e) {}
    postToRN(state);
  }

  function updateFocusStyles() {
    cardN.classList.toggle('is-focused', activeEl === nEl);
    cardK.classList.toggle('is-focused', activeEl === kEl);
  }

  [nEl, kEl].forEach(function (zone) {
    zone.addEventListener('focus', function () {
      activeEl = zone;
      updateFocusStyles();
      emitActiveState();
    });
    zone.addEventListener('input', function () {
      saveSelection();
      scheduleChange();
      emitActiveState();
    });
    zone.addEventListener('keyup', function () {
      saveSelection();
      emitActiveState();
    });
    zone.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'IMG') {
        clearSelectedImg();
        selectedImg = e.target;
        selectedImg.classList.add('is-selected-image');
        activeEl = zone;
        updateFocusStyles();
        emitActiveState();
        return;
      }
      clearSelectedImg();
      saveSelection();
      emitActiveState();
    });
  });

  document.addEventListener('selectionchange', function () {
    saveSelection();
    emitActiveState();
  });

  window.__editorBridge = {
    execCommand: function (cmd, val) {
      restoreSelection();
      if (cmd === 'blockquote') {
        var cur = '';
        try { cur = (document.queryCommandValue('formatBlock') || '').toLowerCase(); } catch (e) {}
        document.execCommand('formatBlock', false, cur === 'blockquote' ? 'p' : 'blockquote');
      } else if (cmd === 'formatBlock') {
        document.execCommand('formatBlock', false, val || 'p');
      } else {
        document.execCommand(cmd, false, val !== undefined ? val : null);
      }
      saveSelection();
      emitChangeNow();
      emitActiveState();
    },
    insertImage: function (url, alt) {
      clearSelectedImg();
      restoreSelection();
      var img = document.createElement('img');
      img.setAttribute('src', url);
      if (alt) img.setAttribute('alt', alt);
      img.style.width = '100%';
      img.style.maxWidth = '100%';
      img.style.height = 'auto';

      var sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && activeEl.contains(sel.getRangeAt(0).startContainer)) {
        var r = sel.getRangeAt(0);
        r.deleteContents();
        r.insertNode(img);
        var p = document.createElement('p');
        p.innerHTML = '<br>';
        img.parentNode.insertBefore(p, img.nextSibling);
      } else {
        activeEl.appendChild(img);
      }
      emitChangeNow();
      emitActiveState();
    },
    insertTable: function (rows, cols) {
      restoreSelection();
      var rCount = Math.max(2, rows || 2);
      var cCount = Math.max(2, cols || 2);
      var html = '<table><thead><tr>';
      for (var c = 0; c < cCount; c++) {
        html += '<th>Kolom ' + (c + 1) + '</th>';
      }
      html += '</tr></thead><tbody>';
      for (var r = 1; r < rCount; r++) {
        html += '<tr>';
        for (var c2 = 0; c2 < cCount; c2++) {
          html += '<td>Isi</td>';
        }
        html += '</tr>';
      }
      html += '</tbody></table><p><br></p>';
      document.execCommand('insertHTML', false, html);
      saveSelection();
      emitChangeNow();
      emitActiveState();
    },
    resizeSelectedImage: function (width) {
      if (!selectedImg) return;
      selectedImg.style.width = width;
      selectedImg.style.height = 'auto';
      emitChangeNow();
      emitActiveState();
    },
    deleteSelectedImage: function () {
      if (!selectedImg) return;
      selectedImg.remove();
      selectedImg = null;
      emitChangeNow();
      emitActiveState();
    },
    setContent: function (nextN, nextK) {
      clearSelectedImg();
      nEl.innerHTML = nextN || '';
      kEl.innerHTML = nextK || '';
      emitChangeNow();
      emitActiveState();
    }
  };
})();
</script>
</body>
</html>`;
}

export const RichTextEditorWebView = forwardRef<RichTextEditorHandle, RichTextEditorWebViewProps>(
  ({ initialNotulensi, initialKesimpulan, baseOrigin, onChange, onActiveStateChange }, ref) => {
    const webViewRef = useRef<{ injectJavaScript: (script: string) => void }>(null);

    // Freeze initial HTML on first mount so typing never reloads the WebView document.
    const initialDocumentHtml = useMemo(
      () => buildEditorHtml(initialNotulensi, initialKesimpulan, baseOrigin),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [baseOrigin],
    );

    const runBridge = (jsCall: string) => {
      webViewRef.current?.injectJavaScript(`(function(){ try { ${jsCall} } catch(e){} })(); true;`);
    };

    useImperativeHandle(ref, () => ({
      execCommand: (command: string, value?: string) => {
        runBridge(
          `window.__editorBridge && window.__editorBridge.execCommand(${JSON.stringify(command)}, ${
            value !== undefined ? JSON.stringify(value) : 'undefined'
          });`,
        );
      },
      insertImage: (url: string, alt?: string) => {
        runBridge(
          `window.__editorBridge && window.__editorBridge.insertImage(${JSON.stringify(url)}, ${JSON.stringify(alt ?? '')});`,
        );
      },
      insertTable: (rows = 2, cols = 2) => {
        runBridge(
          `window.__editorBridge && window.__editorBridge.insertTable(${Number(rows)}, ${Number(cols)});`,
        );
      },
      resizeSelectedImage: (width: string) => {
        runBridge(
          `window.__editorBridge && window.__editorBridge.resizeSelectedImage(${JSON.stringify(width)});`,
        );
      },
      deleteSelectedImage: () => {
        runBridge(`window.__editorBridge && window.__editorBridge.deleteSelectedImage();`);
      },
      setContent: (notulensiHtml: string, kesimpulanHtml: string) => {
        runBridge(
          `window.__editorBridge && window.__editorBridge.setContent(${JSON.stringify(notulensiHtml)}, ${JSON.stringify(kesimpulanHtml)});`,
        );
      },
    }));

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data);
        if (msg?.type === 'CHANGE') {
          onChange({
            notulensi: typeof msg.notulensi === 'string' ? msg.notulensi : '',
            kesimpulan: typeof msg.kesimpulan === 'string' ? msg.kesimpulan : '',
          });
        } else if (msg?.type === 'ACTIVE_STATE' && onActiveStateChange) {
          onActiveStateChange({
            bold: Boolean(msg.bold),
            italic: Boolean(msg.italic),
            underline: Boolean(msg.underline),
            unorderedList: Boolean(msg.unorderedList),
            orderedList: Boolean(msg.orderedList),
            blockquote: Boolean(msg.blockquote),
            block: String(msg.block ?? 'p'),
            activeZone: msg.activeZone === 'kesimpulan' ? 'kesimpulan' : 'notulensi',
            hasSelectedImage: Boolean(msg.hasSelectedImage),
            selectedImageWidth: String(msg.selectedImageWidth ?? ''),
          });
        }
      } catch {
        // Ignore malformed bridge messages
      }
    };

    return (
      <View style={styles.wrapper}>
        <ImperativeWebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: initialDocumentHtml, baseUrl: baseOrigin }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView={false}
          nestedScrollEnabled
          style={styles.webview}
        />
      </View>
    );
  },
);

RichTextEditorWebView.displayName = 'RichTextEditorWebView';

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: colors.background,
  },
  webview: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
