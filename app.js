(function () {
  "use strict";
  const form = document.getElementById("simulation-form");
  const runButton = document.getElementById("run-button");
  const exportButton = document.getElementById("export-button");
  const status = document.getElementById("status");
  const progressBar = document.getElementById("progress-bar");
  const progress = document.querySelector(".progress");
  const emptyState = document.getElementById("empty-state");
  const summary = document.getElementById("summary");
  const tableWrapper = document.getElementById("table-wrapper");
  const chartCanvas = document.getElementById("comparison-chart");
  let chart = null;
  let exportRows = [];

  function setProgress(percent, message) {
    progressBar.style.width = `${percent}%`;
    progress.setAttribute("aria-valuenow", String(percent));
    status.textContent = message;
  }
  function cell(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }
  function candidateName(index) {
    return index === null ? "No Condorcet winner" : `Candidate ${String.fromCharCode(65 + index)}`;
  }
  function renderResults(counts, simulations, candidateCount) {
    emptyState.hidden = true;
    summary.hidden = false;
    summary.replaceChildren();
    const cards = document.createElement("div");
    cards.className = "summary-grid";
    for (const [method, values] of Object.entries(counts)) {
      const total = values.reduce((sum, value) => sum + value, 0);
      const top = Math.max(...values);
      const winners = values.map((value, index) => value === top ? index : -1).filter(index => index >= 0);
      const title = winners.map(candidateName).join(" / ");
      const card = document.createElement("article");
      card.className = "summary-card";
      card.append(cell("strong", title));
      card.append(cell("span", `${method} · ${top} of ${simulations} wins`));
      if (total < simulations) card.append(cell("small", `${simulations - total} simulation(s) had no Condorcet winner`));
      cards.append(card);
    }
    summary.append(cards);

    const table = document.createElement("table");
    const head = document.createElement("thead");
    const header = document.createElement("tr");
    header.append(cell("th", "Voting method"));
    for (let i = 0; i < candidateCount; i++) header.append(cell("th", String.fromCharCode(65 + i)));
    header.append(cell("th", "No winner"));
    head.append(header);
    const body = document.createElement("tbody");
    for (const [method, values] of Object.entries(counts)) {
      const row = document.createElement("tr");
      row.append(cell("th", method));
      values.forEach(value => row.append(cell("td", String(value))));
      row.append(cell("td", String(method === "Condorcet" ? simulations - values.reduce((sum, value) => sum + value, 0) : 0)));
      body.append(row);
    }
    table.append(head, body);
    tableWrapper.replaceChildren(table);

    if (typeof Chart !== "undefined") {
      if (chart) chart.destroy();
      const colors = Array.from({ length: candidateCount }, (_, index) => `hsl(${Math.round(index * 360 / candidateCount)} 66% 52%)`);
      chart = new Chart(chartCanvas, {
        type: "bar",
        data: {
          labels: Object.keys(counts),
          datasets: Array.from({ length: candidateCount }, (_, candidate) => ({
            label: candidateName(candidate),
            data: Object.values(counts).map(values => values[candidate]),
            backgroundColor: colors[candidate],
            borderRadius: 5
          }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, max: simulations, ticks: { precision: 0 }, title: { display: true, text: "Number of simulations won" } } },
          plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { footer: items => `${items.reduce((sum, item) => sum + item.parsed.y, 0)} of ${simulations} elections` } } }
        }
      });
    } else {
      status.textContent = "Results are ready. Chart unavailable because the chart library could not load.";
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    runButton.disabled = true;
    exportButton.disabled = true;
    tableWrapper.replaceChildren();
    summary.hidden = true;
    emptyState.hidden = false;
    if (chart) { chart.destroy(); chart = null; }
    const voters = Number(form.elements.voters.value);
    const candidates = Number(form.elements.candidates.value);
    const simulations = Number(form.elements.simulations.value);
    const threshold = Math.min(candidates, Math.max(1, Number(form.elements.approvalK.value)));
    const counts = Object.fromEntries(Object.keys(VotingEngine.methods).map(method => [method, Array(candidates).fill(0)]));
    const random = VotingEngine.createRandom(form.elements.seed.value.trim() || String(Date.now()));
    exportRows = [];
    try {
      for (let simulation = 1; simulation <= simulations; simulation++) {
        const ballots = VotingEngine.generateBallots(voters, candidates, form.elements.model.value, random);
        for (const [method, election] of Object.entries(VotingEngine.methods)) {
          const winner = method === "Approval" ? election(ballots, threshold) : election(ballots);
          if (winner !== null) counts[method][winner]++;
          exportRows.push({ simulation, method, winner: candidateName(winner) });
        }
        if (simulation % 10 === 0 || simulation === simulations) {
          setProgress(Math.round(simulation / simulations * 100), `Simulating ${simulation.toLocaleString()} of ${simulations.toLocaleString()}…`);
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      renderResults(counts, simulations, candidates);
      setProgress(100, "Simulation complete");
      exportButton.disabled = false;
    } catch (error) {
      setProgress(0, error.message || "The simulation could not be completed.");
    } finally {
      runButton.disabled = false;
    }
  });

  exportButton.addEventListener("click", () => {
    if (!exportRows.length) return;
    const quote = value => `"${String(value).replaceAll('"', '""')}"`;
    const csv = ["simulation,method,winner", ...exportRows.map(row => [row.simulation, row.method, row.winner].map(quote).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "voting-simulation-results.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
})();
