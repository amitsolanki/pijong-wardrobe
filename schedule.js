(function (scope) {
  function sorted(rows) {
    if (!Array.isArray(rows) || rows.length > 24) throw Error("Keep at most 24 events in one schedule.");
    const list = rows.slice().sort((a,b)=>a.start-b.start);
    list.forEach((r,i)=>{
      if (![r.start,r.end].every(n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000) || r.start>=r.end)
        throw Error("Choose an end time after the start.");
      if (i && list[i-1].end > r.start) throw Error("These dates overlap another event. Choose a free time.");
      if (!["classic","villain","jungle","upload"].includes(r.art)) throw Error("Choose an outfit.");
      if (r.art==="upload" && (typeof r.name!=="string"||!r.name.trim()||r.name.length>48||![1,2].includes(r.grid)||typeof r.image!=="string"||!r.image.startsWith("iVBORw0KGgo")||r.image.length>2796204))
        throw Error("Choose a square PNG up to 2 MB and name the outfit.");
    });
    if (JSON.stringify(list).length>8000000) throw Error("Schedule too large. Remove old events or reduce image sizes.");
    return list;
  }
  scope.PipSchedule={sorted};
})(globalThis);
