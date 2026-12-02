const shapes = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  deals:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12q9 5 18 0m-9 1v3"/>',
  spark:'<path d="m12 2 2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3L12 2zM20 16l.8 2.2L23 19l-2.2.8L20 22l-.8-2.2L17 19l2.2-.8z"/>',
  trend:'<path d="m3 17 6-6 4 4 8-10m-6 0h6v6"/>',
  layers:'<path d="m2 8 10-5 10 5-10 5zm1 5 9 4 9-4m-18 5 9 4 9-4"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  right:'<path d="m9 5 7 7-7 7"/>', down:'<path d="m6 9 6 6 6-6"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  send:'<path d="m3 10 18-7-7 18-2.5-8.5L3 10Zm8.5 2.5L21 3"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>', message:'<path d="M20 15a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z"/>'
};
function icon(name,size=18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`;
}
function emblem(id) {
  const art = Array.from({length:id==='luma'?14:9},(_,i) => {
    if(id==='atlas')return `<ellipse cx="24" cy="24" rx="8" ry="18" transform="rotate(${i*20} 24 24)"/>`;
    if(id==='luma')return `<path d="M24 24Q19 18 22 6Q30 11 24 24" transform="rotate(${i*360/14} 24 24)"/>`;
    return `<ellipse cx="24" cy="${10+i*3.3}" rx="${8+8*Math.sin(i*Math.PI/8)}" ry="5.2" transform="rotate(-18 24 24)"/>`;
  }).join('');
  return `<span class="emblem ${id}"><svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.15">${art}</svg></span>`;
}
export {icon,emblem};
