// The few rules the kit has no class for: words on their waveform, the strip, and what stops moving with reduced motion.
const css = `
[data-cs=word]{display:inline-flex;flex-direction:column;align-items:stretch;cursor:text;border-radius:3px;padding:0 2px;touch-action:pan-y;max-width:100%}
[data-cs=word]>span{white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px;line-height:22px;text-align:center;transition:color .16s ease-out}
[data-cs=word]>svg{display:block;width:100%;height:12px;transition:transform .2s ease-out,opacity .2s ease-out;transform-origin:50% 50%}
[data-cs=word][data-out=true]>span{color:var(--fg-disabled);text-decoration:line-through}
[data-cs=word][data-out=true]>svg{transform:scaleY(.12);opacity:.7}
[data-cs=word][data-sel=true]{background:var(--selection)}
[data-cs=word][data-now=true]{background:var(--bg-emphasis)}
[data-cs=word][data-at=true]{box-shadow:0 0 0 1.5px var(--focus)}
[data-cs=script]{outline:none;user-select:none;-webkit-user-select:none}
[data-cs=script]:not(:focus-within) [data-at=true]{box-shadow:none}
[data-cs=pause]{display:inline-flex;align-items:flex-end;height:34px;cursor:ew-resize;position:relative;touch-action:none;border-radius:3px;vertical-align:bottom}
[data-cs=pause]>i{display:block;height:7px;border:solid var(--border-strong);border-width:0 1px 1px 1px;margin-bottom:2px;transition:width .16s ease-out}
[data-cs=pause][data-held=true]>i{transition:none}
[data-cs=pause]:hover>i,[data-cs=pause]:focus-visible>i,[data-cs=pause][data-held=true]>i{border-color:var(--fg)}
[data-cs=pause]>b{position:absolute;left:0;right:0;bottom:12px;font-weight:400;font-size:10px;line-height:12px;color:var(--fg-tertiary);text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums}
[data-cs=pause]:focus-visible,[data-cs=seam]:focus-visible,[data-cs=strip]:focus-visible,[data-cs=drag]:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
[data-cs=seam]{display:inline-flex;width:14px;height:34px;align-items:stretch;justify-content:center;cursor:pointer;border-radius:3px;background:none;border:0;padding:4px 0;vertical-align:bottom}
[data-cs=seam]>i{width:2px;background:var(--fg-tertiary);border-radius:1px;transition:background .12s ease-out}
[data-cs=seam]:hover{background:var(--bg-emphasis)}[data-cs=seam]:hover>i{background:var(--fg)}
[data-cs=seam][data-tight=true]>i{background:var(--status-waiting)}
[data-cs=line]{position:relative;content-visibility:auto;contain-intrinsic-size:auto 46px;border-radius:6px}
[data-cs=line]:hover{background:var(--bg-subtle)}
[data-cs=line] [data-cs=tools]{opacity:0;transition:opacity .12s ease-out}
[data-cs=line]:hover [data-cs=tools],[data-cs=line]:focus-within [data-cs=tools],[data-cs=tools][data-stay=true]{opacity:1}
[data-cs=piece]{transition:transform .24s cubic-bezier(.23,1,.32,1)}
[data-cs=strip]{cursor:pointer;touch-action:none}
[data-cs=drag]{cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}[data-cs=drag]:active{cursor:grabbing}
[data-cs=film]:hover>i{opacity:1}
@media (hover:none){[data-cs=line] [data-cs=tools]{opacity:1}}
@media (prefers-reduced-motion:reduce){[data-cs]{transition:none!important}[data-cs] *{transition:none!important}}
`;
export const Style = () => <style>{css}</style>;
