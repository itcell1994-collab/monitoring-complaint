(function () {
  const data = window.PHQ_DATA || { complaints: [], meta: {} };
  const complaints = data.complaints || [];
  const rowsPerPage = 25;
  const colors = {
    pending: "#bb7a12",
    disposed: "#2d7a4f",
    unknown: "#526170",
  };

  let page = 1;
  const state = {
    search: "",
    status: "All",
    district: "All",
    mode: "All",
    from: "",
    to: "",
    sort: "newest",
  };

  const els = {
    lastUpdated: document.getElementById("lastUpdated"),
    searchInput: document.getElementById("searchInput"),
    statusFilter: document.getElementById("statusFilter"),
    districtFilter: document.getElementById("districtFilter"),
    modeFilter: document.getElementById("modeFilter"),
    fromDate: document.getElementById("fromDate"),
    toDate: document.getElementById("toDate"),
    resetFilters: document.getElementById("resetFilters"),
    exportCsv: document.getElementById("exportCsv"),
    sortBy: document.getElementById("sortBy"),
    totalComplaints: document.getElementById("totalComplaints"),
    visibleComplaints: document.getElementById("visibleComplaints"),
    pendingComplaints: document.getElementById("pendingComplaints"),
    disposedComplaints: document.getElementById("disposedComplaints"),
    agedPending: document.getElementById("agedPending"),
    pendingShare: document.getElementById("pendingShare"),
    disposedShare: document.getElementById("disposedShare"),
    statusDonut: document.getElementById("statusDonut"),
    statusLegend: document.getElementById("statusLegend"),
    trendChart: document.getElementById("trendChart"),
    districtChart: document.getElementById("districtChart"),
    officeChart: document.getElementById("officeChart"),
    complaintRows: document.getElementById("complaintRows"),
    pageInfo: document.getElementById("pageInfo"),
    prevPage: document.getElementById("prevPage"),
    nextPage: document.getElementById("nextPage"),
  };

  function fmt(num) {
    return new Intl.NumberFormat("en-IN").format(num || 0);
  }

  function percent(part, whole) {
    if (!whole) return "0%";
    return `${Math.round((part / whole) * 100)}%`;
  }

  function clean(value, fallback = "Not available") {
    return value && String(value).trim() ? String(value).trim() : fallback;
  }

  function optionList(items) {
    return ["All", ...Array.from(new Set(items.filter(Boolean))).sort((a, b) => a.localeCompare(b))];
  }

  function fillSelect(select, options) {
    select.innerHTML = options.map((value) => `<option value="${escapeAttr(value)}">${escapeHtml(value)}</option>`).join("");
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  function getStatus(row) {
    const status = clean(row.statusGroup, "unknown").toLowerCase();
    if (status.includes("pending")) return "pending";
    if (status.includes("disposed")) return "disposed";
    return "unknown";
  }

  function matches(row) {
    const registered = row.registeredDate || "";
    const haystack = [
      row.complaintNo,
      row.complainant,
      row.district,
      row.policeStation,
      row.office,
      row.statusRaw,
      row.category,
      row.ioDetails,
      row.description,
    ].join(" ").toLowerCase();

    if (state.search && !haystack.includes(state.search.toLowerCase())) return false;
    if (state.status !== "All" && getStatus(row) !== state.status.toLowerCase()) return false;
    if (state.district !== "All" && row.district !== state.district) return false;
    if (state.mode !== "All" && row.receptionMode !== state.mode) return false;
    if (state.from && registered < state.from) return false;
    if (state.to && registered > state.to) return false;
    return true;
  }

  function sortRows(rows) {
    return [...rows].sort((a, b) => {
      if (state.sort === "oldest") return (a.registeredDate || "").localeCompare(b.registeredDate || "");
      if (state.sort === "pendingAge") return (b.pendingDays || 0) - (a.pendingDays || 0);
      if (state.sort === "district") return clean(a.district).localeCompare(clean(b.district));
      return (b.registeredDate || "").localeCompare(a.registeredDate || "");
    });
  }

  function countBy(rows, keyFn) {
    return rows.reduce((acc, row) => {
      const key = clean(keyFn(row), "Not available");
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  }

  function topEntries(counts, limit) {
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit);
  }

  function renderMetrics(rows) {
    const pending = rows.filter((row) => getStatus(row) === "pending").length;
    const disposed = rows.filter((row) => getStatus(row) === "disposed").length;
    const aged = rows.filter((row) => getStatus(row) === "pending" && Number(row.pendingDays || 0) > 7).length;
    els.totalComplaints.textContent = fmt(complaints.length);
    els.visibleComplaints.textContent = `${fmt(rows.length)} in current view`;
    els.pendingComplaints.textContent = fmt(pending);
    els.disposedComplaints.textContent = fmt(disposed);
    els.agedPending.textContent = fmt(aged);
    els.pendingShare.textContent = percent(pending, rows.length);
    els.disposedShare.textContent = percent(disposed, rows.length);
  }

  function renderDonut(rows) {
    const counts = {
      pending: rows.filter((row) => getStatus(row) === "pending").length,
      disposed: rows.filter((row) => getStatus(row) === "disposed").length,
      unknown: rows.filter((row) => getStatus(row) === "unknown").length,
    };
    const total = Math.max(rows.length, 1);
    let cursor = 0;
    const stops = Object.entries(counts).map(([key, value]) => {
      const start = cursor;
      cursor += (value / total) * 360;
      return `${colors[key]} ${start}deg ${cursor}deg`;
    });
    els.statusDonut.style.background = `conic-gradient(${stops.join(", ")})`;
    els.statusLegend.innerHTML = Object.entries(counts)
      .map(([key, value]) => `
        <div class="legend-row">
          <span class="swatch" style="background:${colors[key]}"></span>
          <span>${key[0].toUpperCase()}${key.slice(1)}</span>
          <strong>${fmt(value)} · ${percent(value, rows.length)}</strong>
        </div>
      `)
      .join("");
  }

  function renderTrend(rows) {
    const counts = countBy(rows, (row) => row.registeredDate || "No date");
    const dates = Array.from(new Set(complaints.map((row) => row.registeredDate).filter(Boolean))).sort();
    const max = Math.max(...dates.map((date) => counts[date] || 0), 1);
    els.trendChart.style.setProperty("--bars", dates.length);
    els.trendChart.innerHTML = dates
      .map((date) => {
        const value = counts[date] || 0;
        const day = date.slice(-2);
        return `<div class="bar" title="${escapeAttr(date)}: ${fmt(value)}" style="height:${Math.max(2, (value / max) * 100)}%"><span>${day}</span></div>`;
      })
      .join("");
  }

  function renderRankList(el, entries) {
    const max = Math.max(...entries.map((entry) => entry[1]), 1);
    el.innerHTML = entries.length
      ? entries.map(([name, value]) => `
          <div class="rank-row">
            <span class="rank-name" title="${escapeAttr(name)}">${escapeHtml(name)}</span>
            <span class="track"><span class="fill" style="width:${Math.max(2, (value / max) * 100)}%"></span></span>
            <strong>${fmt(value)}</strong>
          </div>
        `).join("")
      : `<p class="muted">No records match the current filters.</p>`;
  }

  function renderCharts(rows) {
    renderDonut(rows);
    renderTrend(rows);
    renderRankList(els.districtChart, topEntries(countBy(rows, (row) => row.district), 10));
    renderRankList(
      els.officeChart,
      topEntries(countBy(rows.filter((row) => getStatus(row) === "pending"), (row) => row.office), 10)
    );
  }

  function renderTable(rows) {
    const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
    page = Math.min(page, totalPages);
    const start = (page - 1) * rowsPerPage;
    const visible = rows.slice(start, start + rowsPerPage);
    els.complaintRows.innerHTML = visible.length
      ? visible.map((row) => {
          const status = getStatus(row);
          return `
            <tr>
              <td>
                <strong>${escapeHtml(row.complaintNo)}</strong>
                <span class="desc">${escapeHtml(row.description || "No description available")}</span>
                <span class="muted">${escapeHtml(row.complainant)} · ${escapeHtml(row.mobileMasked)}</span>
              </td>
              <td>${escapeHtml(row.registeredDateDisplay || row.registeredDate || "Not available")}</td>
              <td>
                <strong>${escapeHtml(row.district)}</strong>
                <span class="desc">${escapeHtml(row.policeStation)}</span>
              </td>
              <td>
                <span class="pill ${status}">${escapeHtml(row.statusRaw || status)}</span>
                <span class="desc">${row.pendingDays ? `${fmt(row.pendingDays)} days pending` : escapeHtml(row.disposalDateDisplay || "")}</span>
              </td>
              <td>${escapeHtml(row.receptionMode)}</td>
              <td>${escapeHtml(row.category)}</td>
              <td>
                <strong>${escapeHtml(row.ioDetails || "EO not assigned")}</strong>
                <span class="desc">${escapeHtml(row.office)}</span>
              </td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="7" class="muted">No complaints match the current filters.</td></tr>`;
    els.pageInfo.textContent = `Page ${page} of ${totalPages}`;
    els.prevPage.disabled = page <= 1;
    els.nextPage.disabled = page >= totalPages;
  }

  function render() {
    const filtered = sortRows(complaints.filter(matches));
    renderMetrics(filtered);
    renderCharts(filtered);
    renderTable(filtered);
  }

  function resetFilters() {
    state.search = "";
    state.status = "All";
    state.district = "All";
    state.mode = "All";
    state.from = "";
    state.to = "";
    state.sort = "newest";
    els.searchInput.value = "";
    els.statusFilter.value = "All";
    els.districtFilter.value = "All";
    els.modeFilter.value = "All";
    els.fromDate.value = "";
    els.toDate.value = "";
    els.sortBy.value = "newest";
    page = 1;
    render();
  }

  function exportVisibleCsv() {
    const rows = sortRows(complaints.filter(matches));
    const headers = ["complaintNo", "registeredDate", "district", "policeStation", "statusRaw", "receptionMode", "category", "office", "ioDetails"];
    const csv = [
      headers.join(","),
      ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "phq-complaint-dashboard-view.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function init() {
    fillSelect(els.statusFilter, ["All", "Pending", "Disposed", "Unknown"]);
    fillSelect(els.districtFilter, optionList(complaints.map((row) => row.district)));
    fillSelect(els.modeFilter, optionList(complaints.map((row) => row.receptionMode)));
    els.lastUpdated.textContent = `${fmt(complaints.length)} complaints loaded from April 2026 source data`;

    els.searchInput.addEventListener("input", (event) => {
      state.search = event.target.value.trim();
      page = 1;
      render();
    });
    els.statusFilter.addEventListener("change", (event) => {
      state.status = event.target.value;
      page = 1;
      render();
    });
    els.districtFilter.addEventListener("change", (event) => {
      state.district = event.target.value;
      page = 1;
      render();
    });
    els.modeFilter.addEventListener("change", (event) => {
      state.mode = event.target.value;
      page = 1;
      render();
    });
    els.fromDate.addEventListener("change", (event) => {
      state.from = event.target.value;
      page = 1;
      render();
    });
    els.toDate.addEventListener("change", (event) => {
      state.to = event.target.value;
      page = 1;
      render();
    });
    els.sortBy.addEventListener("change", (event) => {
      state.sort = event.target.value;
      render();
    });
    els.prevPage.addEventListener("click", () => {
      page -= 1;
      render();
    });
    els.nextPage.addEventListener("click", () => {
      page += 1;
      render();
    });
    els.resetFilters.addEventListener("click", resetFilters);
    els.exportCsv.addEventListener("click", exportVisibleCsv);
    render();
  }

  init();
})();
