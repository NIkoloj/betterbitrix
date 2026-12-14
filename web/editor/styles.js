(() => {
  'use strict';

  const darkStyles = `
      :host { color-scheme:dark; color:var(--bb-chat-text,#f2f7fc); }
      .mention-chip {color:var(--bb-chat-link,#88cbff);background:var(--bb-chat-raised,#24374a);}
      .center,.command-palette,.selection-toolbar,.quick-toolbar,dialog,.inline-form { background:var(--bb-chat-panel,#1a2836); border-color:var(--bb-chat-border,#41586d); }
      dialog::backdrop { background:var(--bb-chat-scrim,#09111bb8); }
      header,footer,.toolbar { background:var(--bb-chat-panel,#1a2836); border-color:var(--bb-chat-border,#41586d); }
      button,input,select { color:var(--bb-chat-text,#f2f7fc); background:var(--bb-chat-raised,#24374a); border-color:var(--bb-chat-border,#41586d); }
      .template-library,.work-emoji-bar,.style-menu summary,.style-options,.settings-panel,.draft-picker summary,.draft-list,.disk-attachment,.handoff-notice {
        background:var(--bb-chat-raised,#24374a); border-color:var(--bb-chat-border,#41586d);
      }
      .template-list > p {color:var(--bb-alt-editor-muted,#59647c);}
      .preview {border-color:var(--bb-alt-editor-edge,#d3e6ee);}
      .template-toolbar {border-color:var(--bb-chat-border,#41586d);}
      .command-group > p,.command-palette > small,.template-status,.template-open small {color:var(--bb-chat-muted,#bdcfdf);}
      .template-status[data-error] {color:var(--bb-chat-error-text,#ffa9ba);}
      .handoff-notice { color:var(--bb-chat-text,#f2f7fc); }
      .manual-sizes,.bar,.toolbar .group + .group { border-color:var(--bb-chat-border,#41586d); }
      .center,.canvas,.source {color:var(--bb-chat-text,#f2f7fc);background:var(--bb-chat-bg,#0e1621);}
      .quick-group + .quick-group {border-color:var(--bb-chat-border,#41586d);}
      .quick-button[aria-pressed="true"] {background:var(--bb-chat-selected,#315a80);}
      .command-item[aria-current="true"] {background:var(--bb-chat-selected,#315a80);}

      .preview { background:var(--bb-chat-in,#253647); }
      .canvas:empty::before,input::placeholder,.style-option small,.size-option small,.settings-panel p,.draft-open small,
      .quote,.status,.disk-help,.preview-note,.media-tools span,.media-list figcaption { color:var(--bb-chat-muted,#bdcfdf); }
      button:not(:disabled):hover { background:var(--bb-chat-hover,#30475e); border-color:var(--bb-chat-border,#41586d); }
      .launch,.tab[aria-pressed="true"],.width[aria-pressed="true"],button[aria-expanded="true"] {
        color:var(--bb-chat-text,#f2f7fc); background:var(--bb-chat-selected,#315a80); border-color:var(--bb-chat-border,#41586d);
      }
      .canvas a,.delivery a,.quote-mark { color:var(--bb-chat-link,#88cbff); }
      .canvas code { background:var(--bb-chat-raised,#24374a); }
      .quote { border-color:var(--bb-chat-link,#88cbff); }
      .status[data-error],button.draft-remove { color:var(--bb-chat-error-text,#ffa9ba); }
      .primary { color:var(--bb-alt-ink,#fff); background:var(--bb-alt-action,var(--bb-chat-accent,#32628b)); border-color:var(--bb-alt-action,var(--bb-chat-accent,#32628b)); }
      .primary:not(:disabled):hover { color:var(--bb-alt-ink,#fff); background:var(--bb-alt-action-hover,var(--bb-chat-accent-hover,#3c6b95)); border-color:var(--bb-alt-action-hover,var(--bb-chat-accent-hover,#3c6b95)); }
      :focus-visible { outline-color:var(--bb-chat-link,#88cbff); }
  `;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { color-scheme: light; color: #242a3b; font: 14px/1.45 "Segoe UI", system-ui, sans-serif; }
    *, *::before, *::after { box-sizing: border-box; }
    button, input, select, textarea { font: inherit; }
    button, select { cursor: pointer; }
    button:disabled { cursor: default; opacity: .48; }
    :focus-visible { outline: 2px solid #5364d8; outline-offset: 2px; }
    [hidden] { display: none !important; }
    button {
      background: #fff; color: inherit; border: 1px solid #dfe3ef; border-radius: 7px;
      padding: 6px 10px; white-space: nowrap;
    }
    button:not(:disabled):hover { background: #f0f2ff; border-color: #b7c1f1; }
    .launch {
      display: inline-flex; align-items: center; gap: 6px; margin: 3px 4px; padding: 5px 9px;
      font-weight: 600; color: #37419a; background: #f1f3ff; border-color: #d8ddfb;
    }
    :host([data-betterbitrix-inline]) { display: inline-flex; flex: 0 0 24px; align-self: center; }
    button.launch-icon, button.launch-icon:not(:disabled):hover {
      display: grid; place-items: center; width: 24px; height: 24px; padding: 0;
      border: 0; border-radius: 4px; background: transparent; color: #bdc1c6;
    }
    button.launch-icon:not(:disabled):hover { color: #8f959a; }
    .launch-icon svg {
      width: 21px; height: 21px; fill: none; stroke: currentColor;
      stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
    }
    dialog {
      width: min(940px, calc(100vw - 32px)); max-width: none; max-height: min(90vh, 880px);
      padding: 0; border: 1px solid #dbe1ef; border-radius: 16px; overflow: hidden;
      color: inherit; background: #f4f6fb; box-shadow: 0 24px 80px #17204445;
    }
    dialog::backdrop { background: #17204470; }
    dialog[data-library-open] {width:min(1210px,calc(100vw - 32px));}
    .frame {
      display:flex;position:relative;min-width:0;height:min(78vh,730px);
      max-height:min(90vh,880px);
    }
    .editor-main {position:relative;display:flex;flex-direction:column;flex:1 1 0;min-width:0;min-height:0;}
    .sr-only {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}


    header, footer {
      display: flex; align-items: center; gap: 10px; justify-content: space-between;
      padding:8px 12px;background:#fff;flex:none;
    }
    header { border-bottom: 1px solid #e6e9f2; }
    header h2 { margin: 0; font-size: 18px; font-weight: 650; letter-spacing: -.025em; }
    header > .group { flex: none; align-items: stretch; flex-wrap: nowrap; gap: 8px; }
    button.close {
      display:grid;place-items:center;inline-size:36px;min-block-size:34px;padding:0;
      color: #fff; background: #c43856; border-color: #c43856;
    }
    button.close:not(:disabled):hover { background: #a92945; border-color: #a92945; }
    .close::before, .close::after {
      content: ""; grid-area: 1 / 1; inline-size: 16px; border-block-start: 2px solid currentColor;
    }
    .close::before { transform: rotate(45deg); }
    .close::after { transform: rotate(-45deg); }
    .center {flex:1 1 0;min-width:0;overflow:auto;min-height:0;scrollbar-gutter:stable;}
    .editor-main > .delivery, .editor-main > footer {flex:none;}

    .mode-switch,.mode-switch > .group {display:flex;align-items:center;flex-wrap:wrap;gap:3px;min-width:0;}
    .mode-switch .tab,.mode-switch .width {border-color:transparent;padding:4px 8px;line-height:1.35;}
    .mode-switch .tab:not([aria-pressed="true"]),.mode-switch .width:not([aria-pressed="true"]) {background:transparent;}
    .group {display:flex;flex-wrap:wrap;gap:5px;align-items:center;}
    .tab[aria-pressed="true"],.width[aria-pressed="true"],button[aria-expanded="true"] {
      color:#35409e;font-weight:650;background:#e8ebff;border-color:#cdd5fa;
    }
    .utility-strip {position:relative;z-index:5;flex:none;}
    .quick-toolbar {
      display:flex;align-items:center;gap:7px;min-width:0;padding:4px 10px;background:#fff;
      border-block-end:1px solid #e6e9f2;overflow-x:auto;overscroll-behavior-inline:contain;
    }
    .quick-group {display:flex;flex:0 0 auto;align-items:center;gap:2px;}
    .quick-group + .quick-group {border-inline-start:1px solid #dfe3ef;padding-inline-start:7px;}
    .quick-button,.quick-style,.quick-size,.commands-toggle {
      box-sizing:border-box;min-height:30px;border-radius:5px;border-color:transparent;padding:3px 6px;line-height:1.2;
    }
    .quick-button {display:grid;place-items:center;inline-size:30px;flex:none;font-size:14px;}
    .quick-button svg {inline-size:17px;block-size:17px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
    .quick-button[aria-pressed="true"] {background:#e8ebff;}
    .quick-style,.quick-size {cursor:pointer;font-size:13px;width:73px;}
    .quick-button.quick-labeled {display:flex;align-items:center;gap:3px;inline-size:auto;font-size:12px;padding-inline:5px;}
    .quick-labeled svg {inline-size:15px;block-size:15px;}

    .quick-toolbar :focus-visible {outline-offset:-2px;}
    @media (pointer:coarse) {
      .quick-button {inline-size:38px;min-height:38px;}
      .quick-style,.quick-size,.commands-toggle {min-height:38px;}
    }
    .editor-chrome {position:absolute;inset:0;z-index:4;pointer-events:none;}
    .selection-toolbar {
      position:absolute;display:flex;align-items:center;flex-wrap:wrap;gap:3px;pointer-events:auto;
      max-width:calc(100% - 16px);background:#fff;border:1px solid #dfe3ef;border-radius:8px;
      padding:3px;box-shadow:0 6px 20px #17204430;
    }
    .selection-toolbar button,.selection-toolbar summary {min-height:27px;padding:3px 6px;line-height:1.25;font-size:13px;}
    .selection-toolbar button.icon {min-width:26px;}
    .editor-popups {position:absolute;z-index:5;inset:calc(100% + 4px) 10px auto 10px;pointer-events:none;}
    .editor-popups > :not([hidden]) {
      pointer-events:auto;max-height:min(350px,48vh);overflow:auto;border:1px solid #dfe3ef;
      border-radius:10px;box-shadow:0 8px 24px #17204435;
    }
    .editor-popups:has(> :not([hidden])) {display:block;}
    .command-palette {
      position:absolute;z-index:6;display:flex;flex-direction:column;gap:4px;
      background:#fff;padding:6px;border:1px solid #dfe3ef;border-radius:8px;
      box-shadow:0 6px 18px #17204430;overflow:hidden;
    }
    .command-palette input {width:100%;flex:none;min-height:30px;}
    .command-list {min-height:0;overflow:auto;overscroll-behavior:contain;}
    .command-palette.at-caret > small {display:none;}
    .command-palette.at-caret .command-group > p {display:none;}
    .command-palette.at-caret .command-item {padding-block:3px;}
    .command-group {display:grid;grid-template-columns:minmax(0,1fr);}
    .command-group > p,.command-palette > small {font-size:11px;color:#59647c;margin:5px 5px 3px;}
    .command-item {width:100%;text-align:left;border-color:transparent;padding:4px 6px;font-size:13px;}
    .command-item[aria-current="true"] {background:#e8ebff;border-color:#cdd5fa;}
    button.commands-toggle {font-weight:600;}
    .mention-chip { color:#1769a3;background:#e6f3ff;border-radius:4px;padding:0 3px;white-space:nowrap; }
    .template-library {
      display:flex;flex-direction:column;align-self:stretch;
      flex:0 0 320px;width:320px;max-width:42%;min-width:0;min-height:0;overflow:hidden;
      background:#f9faff;border-inline-start:1px solid #e6e9f2;
    }
    .template-toolbar {flex:none;padding:14px 14px 8px;border-block-end:1px solid #e6e9f2;}
    .template-heading {display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;}
    .template-heading h3 {margin:0;font-size:15px;}
    .template-close {min-width:30px;padding:3px 7px;}
    .template-filters,.template-tools {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-bottom:6px;}
    .template-filters input,.template-filters select,.template-tools select,.template-tools button {width:100%;min-width:0;}
    .template-tools button {white-space:normal;padding-inline:5px;}
    .template-list {
      display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:5px;
      padding:8px 14px 14px;min-height:0;overflow:auto;overscroll-behavior:contain;
    }
    .template-row {display:flex;gap:4px;min-width:0;align-items:center;}
    .template-open {flex:1;min-width:0;text-align:left;white-space:normal;}
    .template-open small {display:block;color:#59647c;text-wrap:pretty;}
    .template-list > p,.template-status {margin:5px 0;color:#59647c;font-size:12px;}
    .template-status[data-error] {color:#b43b46;}
    .template-status:empty {display:none;}
    .template-form {display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0;}
    .template-form label {font-size:12px;}
    .work-emoji-bar { padding: 8px 20px; background: #f9faff; border-bottom: 1px solid #e6e9f2; }
    .work-emoji-bar input { width: min(320px, 100%); }
    .work-emoji-grid {
      display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;
      max-height: min(112px, 23vh); overflow: auto; overscroll-behavior: contain;
    }
    .work-emoji-tile { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px; }
    .work-emoji-glyph { font: 17px/1.2 "Segoe UI Emoji", "Apple Color Emoji", sans-serif; }
    .work-picker-icon, .canvas img.work-inline-icon { width: 20px; height: 20px; object-fit: contain; display: inline-block; vertical-align: middle; }
    .style-menu { position: relative; }
    .style-menu summary {
      padding: 5px 9px; border: 1px solid #dfe3ef; border-radius: 7px; background: #fff; cursor: pointer;
    }
    .style-menu[open] summary { border-color: #b7c1f1; }
    .style-options {
      position: absolute; z-index: 3; inset: calc(100% + 4px) auto auto 0;
      width: min(258px, calc(100vw - 54px)); max-height: min(410px, 53vh);
      padding: 6px; border: 1px solid #dfe3ef; border-radius: 10px; background: #fff;
      overflow: auto; box-shadow: 0 8px 26px #17204430;
    }
    .style-option, .size-option { border-color: transparent; padding: 3px 6px; }
    .style-option {
      display: flex; width: 100%; align-items: baseline; justify-content: space-between;
      gap: 5px; text-align: left;
    }
    .style-option small, .size-option small { color: #53617b; font-size: 11px; }
    .manual-sizes {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2px;
      margin-top: 5px; padding-top: 5px; border-top: 1px solid #dfe3ef;
    }
    .size-option { display: grid; justify-items: center; align-content: end; line-height: 1.15; }
    .bold { font-weight: 800; } .italic { font-style: italic; }
    .underline { text-decoration: underline; } .strikeThrough { text-decoration: line-through; }
    input, select {
      min-height: 33px; color: inherit; border: 1px solid #dfe3ef; border-radius: 7px;
      background: #fff; padding: 4px 7px;
    }
    .hex { width: 84px; letter-spacing: .015em; }
    .inline-form {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 10px 20px; background: #edf0fc; border-bottom: 1px solid #e0e5f7;
    }
    .inline-form input[inputmode="url"] { flex: 1 1 240px; min-width: 0; }
    .palette { gap: 7px; }
    .palette input[type="color"] { width: 41px; padding: 3px; cursor: pointer; }
    .swatch::before {
      display: inline-block; vertical-align: -.1em; width: .85em; height: .85em; margin-right: .4em;
      border-radius: 50%; background: var(--swatch); content: "";
    }
    .disk-help { flex-basis: 100%; color: #4b536b; margin: 0; }
    .folder { width: 115px; }
    .thumbnail-option { display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .thumbnail-option input { margin: 0; min-height: auto; }
    .settings-panel { padding: 12px 20px; background: #fff; border-bottom: 1px solid #e6e9f2; }
    .settings-panel h3 { margin: 0 0 8px; font-size: 16px; }
    .settings-panel p { margin: 6px 0 0; max-width: 65ch; color: #4b536b; }
    .settings-panel .status:empty { display: none; }
    .center {background:#fff;}
    .workspace {display:flex;flex-direction:column;min-height:100%;min-width:0;}
    .workspace > .canvas:not(.preview),.workspace > .source {flex:1 0 auto;}


    .canvas, .source {
      width:100%;min-height:160px;padding:clamp(14px,2.4vw,25px);
      border:0;border-radius:0;background:#fff;
      color: #242a3b; line-height: 1.48; font-size: 15px; overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .canvas > div { min-height: 1.48em; }
    .workspace > .canvas:focus,.workspace > .source:focus {outline:0;}
    .workspace > .source {resize:none;}

    .canvas:empty::before { content: attr(aria-placeholder); color: #677188; pointer-events: none; }
    .canvas a { color: #344cb2; text-decoration: underline; }
    .canvas code { font: .93em/1.5 ui-monospace, Consolas, monospace; background: #e8ecf5; padding-inline: .25em; }
    .quote { border-inline-start: 3px solid #8da1e7; color: #44536d; padding-inline-start: 10px; }
    .canvas .quote + .quote { padding-top: 1px; }
    .quote-mark { color: #5263a0; }
    .source { resize: vertical; font: 13px/1.6 ui-monospace, Consolas, monospace; }
    .preview-area {display:grid;justify-items:start;gap:10px;padding:14px;}
    .preview {
      width:min(100%,650px);min-height:90px;background:#eaf4fb;border:1px solid #d3e6ee;border-radius:10px;
      transition: width 150ms ease;
    }
    .preview[data-narrow] { width: min(100%, 300px); }
    .preview-note { margin: 0; color: #4d5771; font-size: 13px; }
    .media-row { margin-block: 8px; min-width: 0; user-select: all; }
    .media-list { display: flex; gap: 8px; flex-wrap: wrap; }
    .media-list.gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 125px), 1fr)); }
    .media-list figure { position: relative; min-width: 0; max-width: 100%; margin: 0; }
    .remove-image { position: absolute; inset: 3px 3px auto auto; padding: 1px 5px; line-height: 1.15; }
    .media-list figcaption { color: #4b536b; font-size: 12px; }
    .media-list img { display: block; width: auto; height: auto; max-width: 100%; max-height: 200px; object-fit: contain; border-radius: 8px; }
    .canvas:not(.preview) .media-list.single img { max-height: min(42vh, 360px); }
    .media-list img[draggable="true"] { cursor: grab; }
    .media-list .broken { display: block; min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
    .media-list .broken[hidden] { display: none; }
    .media-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; user-select: none; }
    .media-tools button { font-size: 12px; padding: 4px 7px; }
    .media-tools span { color: #495470; font-size: 12px; }
    .media-tools .media-layout { font-weight: 650; margin-right: 3px; }
    .disk-attachment { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block: 4px; font-size: .9em; }
    .delivery { flex: none; border-top: 1px solid #dfe4f1; }
    .delivery a { color: #344cb2; }
    .handoff-notice {
      position: fixed; z-index: 2147483647; inset: auto 16px 16px auto; max-width: min(420px, 85vw);
      margin: 0; padding: 10px 13px; border: 1px solid #bec8ea; border-radius: 9px;
      color: #232d51; background: #f0f3ff; box-shadow: 0 8px 22px #17204430; pointer-events: none;
    }
    footer {position:relative;z-index:3;border-top:1px solid #e6e9f2;flex-wrap:wrap;gap:6px;}
    footer > .group {margin-left:auto;}
    footer > .status:empty {display:none;}
    .draft-picker summary {
      display: flex; align-items: center; gap: 9px; list-style: none; cursor: pointer;
      padding: 6px 10px; white-space: nowrap; border: 1px solid #dfe3ef; border-radius: 7px; background: #fff;
    }
    .draft-picker summary::-webkit-details-marker { display: none; }
    .draft-picker summary::after {
      content: ""; width: 7px; height: 7px; margin-block-end: 4px; transform: rotate(45deg);
      border-block-end: 1px solid currentColor; border-inline-end: 1px solid currentColor;
    }
    .draft-picker[open] summary::after { transform: rotate(225deg); margin-block: 4px 0; }
    .draft-list {
      position: absolute; z-index: 4; inset: auto 20px calc(100% + 6px) auto;
      width: min(340px, calc(100% - 40px)); max-height: min(260px, 42vh); padding: 5px;
      margin: 0; list-style: none; overflow: auto; overscroll-behavior: contain;
      border: 1px solid #dfe3ef; border-radius: 10px; background: #fff; box-shadow: 0 8px 26px #17204430;
    }
    .draft-row { display: grid; grid-template-columns: minmax(0, 1fr) 36px; align-items: center; gap: 4px; }
    .draft-open { display: grid; gap: 2px; min-width: 0; text-align: left; }
    .draft-open span { overflow: hidden; text-overflow: ellipsis; }
    .draft-open small { font-size: 11px; color: #53617b; }
    button.draft-open, button.draft-remove { border-color: transparent; background: transparent; }
    button.draft-remove { padding: 0; min-height: 36px; font-size: 21px; line-height: 1; color: #a42443; }
    @media (hover: hover) {
      .draft-row:not(:hover):not(:focus-within) .draft-remove { opacity: 0; }
    }
    .status { margin: 0; flex: 1 1 200px; color: #465474; font-size: 13px; overflow-wrap: anywhere; }
    .status[data-error] { color: #a42443; }
    .primary { color: #fff; background: #495acc; border-color: #495acc; font-weight: 650; }
    .primary:not(:disabled):hover { color: #fff; background: #3d4cbb; border-color: #3d4cbb; }
    @media (max-width: 690px) {
      .template-library {
        position:absolute;z-index:5;inset:0 0 0 auto;width:min(330px,100%);max-width:100%;
        box-shadow:-8px 0 24px #17204430;
      }
    }
    @media (max-width: 600px) {
      dialog,dialog[data-library-open] {width:calc(100vw - 12px);}
      .frame {height:min(88vh,730px);}
      header, footer, .bar, .inline-form { padding-inline: 10px; }
      .settings-panel { padding-inline: 10px; }
      header {flex-wrap:wrap;gap:4px;}
      .mode-switch button {font-size:12px;padding-inline:5px;}
      header > .group {gap:3px;}
      header > .group button {font-size:12px;padding-inline:5px;}

      footer { gap: 5px; }
      .draft-list { right: 10px; width: min(340px, calc(100% - 20px)); }
      .status { flex-basis: 100%; }
    }
    @media (prefers-color-scheme: dark) { ${darkStyles} }
    @media (prefers-reduced-motion: reduce) { .preview { transition: none; } }
  `);
  editorModules.sheet = sheet;
  const darkSheet = new CSSStyleSheet();
  darkSheet.replaceSync(darkStyles);
  editorModules.darkSheet = darkSheet;
})();
