(function () {
  const STORAGE_PREFIX = "edugestao-crud:";

  function normalize(text) {
    return (text || "")
      .toString()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function pageKey(suffix) {
    const page = location.pathname.split("/").pop() || "index.html";
    return STORAGE_PREFIX + page + ":" + suffix;
  }

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function injectStyles() {
    if (document.getElementById("crudStyles")) return;
    const style = document.createElement("style");
    style.id = "crudStyles";
    style.textContent = `
      .crud-modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.42);display:none;align-items:center;justify-content:center;z-index:9999;padding:20px}
      .crud-modal-backdrop.open{display:flex}
      .crud-modal{width:min(720px,100%);max-height:88vh;overflow:auto;background:#fff;border-radius:10px;border:1px solid rgba(15,23,42,.08);box-shadow:0 24px 80px rgba(15,23,42,.24)}
      .crud-modal header{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid rgba(15,23,42,.06)}
      .crud-modal h3{margin:0;font-size:18px}
      .crud-modal form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:18px}
      .crud-field{display:flex;flex-direction:column;gap:6px}
      .crud-field label{font-size:13px;color:#6b7280;font-weight:600}
      .crud-field input,.crud-field textarea,.crud-field select{padding:10px;border-radius:8px;border:1px solid #e6eef9;font:inherit}
      .crud-field textarea{min-height:90px;resize:vertical}
      .crud-actions{display:flex;justify-content:flex-end;gap:10px;padding:0 18px 18px}
      .crud-light-btn{background:#fff;color:#0b63e5;border:1px solid rgba(15,23,42,.08);padding:9px 12px;border-radius:8px;cursor:pointer}
      .crud-primary-btn{background:linear-gradient(180deg,#0b63e5,#0a57c2);color:#fff;border:0;padding:9px 12px;border-radius:8px;cursor:pointer}
      .crud-empty{padding:18px;color:#6b7280;text-align:center}
      .crud-table-actions{display:flex;gap:8px;justify-content:flex-end}
      .crud-status{padding:6px 10px;border-radius:8px;font-weight:700;background:#ecfdf5;color:#047857;border:1px solid rgba(4,120,87,.08);display:inline-flex}
      .crud-status.warn{background:#fffbeb;color:#b45309;border-color:rgba(180,83,9,.08)}
      .crud-status.info{background:#eef6ff;color:#0b63e5;border-color:rgba(11,99,229,.08)}
      @media(max-width:760px){.crud-modal form{grid-template-columns:1fr}}
    `;
    document.head.appendChild(style);
  }

  function createModal() {
    injectStyles();
    let backdrop = document.getElementById("crudModalBackdrop");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "crudModalBackdrop";
    backdrop.className = "crud-modal-backdrop";
    backdrop.innerHTML = `
      <div class="crud-modal" role="dialog" aria-modal="true">
        <header>
          <h3 id="crudModalTitle">Cadastro</h3>
          <button class="crud-light-btn" type="button" data-crud-close>Fechar</button>
        </header>
        <form id="crudModalForm"></form>
        <div class="crud-actions">
          <button class="crud-light-btn" type="button" data-crud-close>Cancelar</button>
          <button class="crud-primary-btn" type="button" id="crudModalSave">Salvar</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelectorAll("[data-crud-close]").forEach((button) => {
      button.addEventListener("click", () => backdrop.classList.remove("open"));
    });
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) backdrop.classList.remove("open");
    });
    return backdrop;
  }

  function openModal(title, fields, values, onSave) {
    const backdrop = createModal();
    const form = backdrop.querySelector("#crudModalForm");
    const saveButton = backdrop.querySelector("#crudModalSave");
    backdrop.querySelector("#crudModalTitle").textContent = title;
    form.innerHTML = "";

    fields.forEach((field, index) => {
      const wrapper = document.createElement("div");
      wrapper.className = "crud-field";
      const id = "crudField" + index;
      const tag = field.long ? "textarea" : "input";
      wrapper.innerHTML = `<label for="${id}">${field.label}</label><${tag} id="${id}" name="${field.name}"></${tag}>`;
      form.appendChild(wrapper);
      wrapper.querySelector("[name]").value = values[field.name] || "";
    });

    saveButton.onclick = function () {
      const next = {};
      fields.forEach((field) => {
        const input = form.querySelector(`[name="${field.name}"]`);
        next[field.name] = input ? input.value.trim() : "";
      });
      onSave(next);
      backdrop.classList.remove("open");
    };
    backdrop.classList.add("open");
    const firstInput = form.querySelector("input,textarea,select");
    if (firstInput) firstInput.focus();
  }

  function isActionHeader(text, element) {
    const raw = (text || "").trim();
    const value = normalize(raw);
    const upper = raw.toUpperCase();
    return Boolean(
      (element && element.classList.contains("actions")) ||
        value.includes("acao") ||
        value.includes("acoes") ||
        /^A.*ES$/.test(upper) ||
        value === ""
    );
  }

  function statusClass(value) {
    const status = normalize(value);
    if (status.includes("pendente") || status.includes("manutencao") || status.includes("regular")) return "warn";
    if (status.includes("revisao") || status.includes("avaliacao") || status.includes("satisfatorio")) return "info";
    return "";
  }

  function renderCell(label, value) {
    const td = document.createElement("td");
    const field = normalize(label);
    if (field.includes("status") || field.includes("desempenho")) {
      const span = document.createElement("span");
      span.className = "crud-status " + statusClass(value);
      span.textContent = value || "-";
      td.appendChild(span);
      return td;
    }
    td.textContent = value || "-";
    return td;
  }

  function getPrimaryButton(table) {
    const main = table.closest("main") || document;
    const buttons = Array.from(main.querySelectorAll("button"));
    return buttons.find((button) => {
      const text = normalize(button.textContent);
      return text.includes("novo") || text.includes("nova") || text.includes("adicionar");
    });
  }

  function addFallbackButton(table, label, onClick) {
    const header = (table.closest("main") || document).querySelector(".controls,.btnRow,.header");
    if (!header) return;
    const button = document.createElement("button");
    button.className = "btn";
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    header.appendChild(button);
  }

  function initTableCrud(table, index) {
    const headerCells = Array.from(table.querySelectorAll("thead th"));
    if (!headerCells.length || !table.tBodies[0]) return;

    const lastHeader = headerCells[headerCells.length - 1];
    const hasActionColumn = isActionHeader(lastHeader.textContent, lastHeader);
    const dataHeaders = (hasActionColumn ? headerCells.slice(0, -1) : headerCells).map((th, fieldIndex) => ({
      label: th.textContent.trim() || "Campo " + (fieldIndex + 1),
      name: "field" + fieldIndex
    }));
    if (!dataHeaders.length) return;

    if (!hasActionColumn) {
      const th = document.createElement("th");
      th.textContent = "ACOES";
      th.className = "actions";
      table.querySelector("thead tr").appendChild(th);
    }

    const key = pageKey("table-" + index);
    const initial = Array.from(table.tBodies[0].rows).map((row, rowIndex) => {
      const cells = Array.from(row.cells).slice(0, dataHeaders.length);
      const values = {};
      dataHeaders.forEach((field, cellIndex) => {
        values[field.name] = (cells[cellIndex] ? cells[cellIndex].textContent : "").trim();
      });
      return { id: Date.now() + "-" + index + "-" + rowIndex, values };
    });
    let records = load(key, initial);
    const tbody = table.tBodies[0];
    const search = (table.closest("main") || document).querySelector(".search");

    function persistAndRender() {
      save(key, records);
      render();
    }

    function openRecord(record) {
      openModal(record ? "Editar registro" : "Novo registro", dataHeaders, record ? record.values : {}, (values) => {
        if (record) {
          record.values = values;
        } else {
          records.unshift({ id: Date.now().toString(), values });
        }
        persistAndRender();
      });
    }

    function filteredRecords() {
      const term = normalize(search ? search.value : "");
      if (!term) return records;
      return records.filter((record) => normalize(Object.values(record.values).join(" ")).includes(term));
    }

    function render() {
      const visible = filteredRecords();
      tbody.innerHTML = "";
      if (!visible.length) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td class="crud-empty" colspan="${dataHeaders.length + 1}">Nenhum registro encontrado.</td>`;
        tbody.appendChild(tr);
        return;
      }

      visible.forEach((record) => {
        const tr = document.createElement("tr");
        dataHeaders.forEach((field) => tr.appendChild(renderCell(field.label, record.values[field.name])));
        const actions = document.createElement("td");
        actions.className = "actions";
        actions.innerHTML = `
          <div class="crud-table-actions">
            <button class="actionBtn" type="button" title="Editar"><i class="mdi mdi-pencil-outline"></i></button>
            <button class="actionBtn delete" type="button" title="Excluir"><i class="mdi mdi-delete-outline"></i></button>
          </div>
        `;
        actions.querySelector(".actionBtn:not(.delete)").addEventListener("click", () => openRecord(record));
        actions.querySelector(".delete").addEventListener("click", () => {
          if (!confirm("Excluir este registro?")) return;
          records = records.filter((item) => item.id !== record.id);
          persistAndRender();
        });
        tr.appendChild(actions);
        tbody.appendChild(tr);
      });
    }

    const primaryButton = getPrimaryButton(table);
    if (primaryButton) {
      primaryButton.type = "button";
      primaryButton.addEventListener("click", (event) => {
        event.preventDefault();
        openRecord(null);
      });
    } else {
      addFallbackButton(table, "Novo Registro", () => openRecord(null));
    }

    if (search) search.addEventListener("input", render);
    render();
  }

  function parseQuestionCard(card, index) {
    const title = card.querySelector(".q-head > div:first-child");
    const statement = Array.from(card.children).find((child) => !child.classList.contains("q-head") && !child.classList.contains("options") && !child.classList.contains("meta"));
    const options = Array.from(card.querySelectorAll(".opt")).map((option) => option.textContent.trim().replace(/^[A-E]\s*/, ""));
    const answer = card.querySelector(".meta span");
    return {
      id: Date.now() + "-question-" + index,
      values: {
        number: title ? title.textContent.replace(/[^\d]/g, "") || String(index + 1).padStart(2, "0") : String(index + 1).padStart(2, "0"),
        statement: statement ? statement.textContent.trim() : "",
        optionA: options[0] || "",
        optionB: options[1] || "",
        optionC: options[2] || "",
        optionD: options[3] || "",
        optionE: options[4] || "",
        answer: answer ? answer.textContent.trim() : "Alternativa A"
      }
    };
  }

  function initQuestionCrud() {
    const list = document.querySelector(".question-list");
    if (!list) return;
    const key = pageKey("questions");
    const fields = [
      { label: "Numero", name: "number" },
      { label: "Enunciado", name: "statement", long: true },
      { label: "Alternativa A", name: "optionA" },
      { label: "Alternativa B", name: "optionB" },
      { label: "Alternativa C", name: "optionC" },
      { label: "Alternativa D", name: "optionD" },
      { label: "Alternativa E", name: "optionE" },
      { label: "Gabarito", name: "answer" }
    ];
    let questions = load(key, Array.from(list.querySelectorAll(".question")).map(parseQuestionCard));
    const addButton = Array.from(document.querySelectorAll("button")).find((button) => normalize(button.textContent).includes("adicionar questao"));

    function persistAndRender() {
      save(key, questions);
      render();
    }

    function openQuestion(question) {
      openModal(question ? "Editar questao" : "Nova questao", fields, question ? question.values : {}, (values) => {
        if (question) {
          question.values = values;
        } else {
          questions.unshift({ id: Date.now().toString(), values });
        }
        persistAndRender();
      });
    }

    function render() {
      list.innerHTML = "";
      questions.forEach((question) => {
        const values = question.values;
        const card = document.createElement("div");
        card.className = "question";
        card.innerHTML = `
          <div class="q-head">
            <div style="font-weight:600">Questao ${values.number || ""}</div>
            <div class="top-right">
              <button class="small-btn" type="button"><i class="mdi mdi-pencil-outline"></i></button>
              <button class="small-btn" type="button"><i class="mdi mdi-delete-outline" style="color:#ef4444"></i></button>
            </div>
          </div>
          <div style="color:var(--muted);margin-bottom:8px">${values.statement || "-"}</div>
          <div class="options">
            ${["A", "B", "C", "D", "E"].map((letter) => `<div class="opt"><div class="label">${letter}</div><div>${values["option" + letter] || "-"}</div></div>`).join("")}
          </div>
          <div class="meta">Gabarito: <span style="color:var(--success,#10b981);font-weight:700">${values.answer || "-"}</span></div>
        `;
        const buttons = card.querySelectorAll("button");
        buttons[0].addEventListener("click", () => openQuestion(question));
        buttons[1].addEventListener("click", () => {
          if (!confirm("Excluir esta questao?")) return;
          questions = questions.filter((item) => item.id !== question.id);
          persistAndRender();
        });
        list.appendChild(card);
      });
    }

    if (addButton) {
      addButton.type = "button";
      addButton.addEventListener("click", (event) => {
        event.preventDefault();
        openQuestion(null);
      });
    }
    render();
  }

  function initQuestionFormCrud() {
    const page = location.pathname.split("/").pop();
    if (page !== "questoes.html") return;
    const inputs = Array.from(document.querySelectorAll("main input.input"));
    const saveButton = Array.from(document.querySelectorAll("main button")).find((button) => normalize(button.textContent) === "salvar");
    if (!inputs.length || !saveButton) return;

    const key = pageKey("form-questions");
    let questions = load(key, []);
    const panel = document.createElement("div");
    panel.style.cssText = "background:var(--card);padding:18px;border-radius:10px;border:1px solid rgba(15,23,42,0.03);max-width:720px;margin-top:16px";
    panel.innerHTML = "<h3>Questoes salvas</h3><div data-question-form-list></div>";
    saveButton.closest("div").after(panel);
    const list = panel.querySelector("[data-question-form-list]");

    function persistAndRender() {
      save(key, questions);
      render();
    }

    function fill(question) {
      inputs.forEach((input, index) => {
        input.value = question.values[index] || "";
      });
    }

    function render() {
      list.innerHTML = "";
      if (!questions.length) {
        list.innerHTML = '<p style="color:var(--muted)">Nenhuma questao salva.</p>';
        return;
      }
      questions.forEach((question) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;border-top:1px solid rgba(15,23,42,0.04)";
        row.innerHTML = `<div><strong>${question.values[0] || "Questao"}</strong><div style="font-size:13px;color:var(--muted)">${question.values.slice(1).filter(Boolean).join(" | ")}</div></div><div style="display:flex;gap:8px"><button class="btn" type="button">Editar</button><button class="btn" type="button" style="background:#fff;color:#ef4444;border:1px solid rgba(239,68,68,.16)">Excluir</button></div>`;
        const buttons = row.querySelectorAll("button");
        buttons[0].addEventListener("click", () => fill(question));
        buttons[1].addEventListener("click", () => {
          if (!confirm("Excluir esta questao?")) return;
          questions = questions.filter((item) => item.id !== question.id);
          persistAndRender();
        });
        list.appendChild(row);
      });
    }

    saveButton.type = "button";
    saveButton.addEventListener("click", (event) => {
      event.preventDefault();
      const values = inputs.map((input) => input.value.trim());
      if (!values.some(Boolean)) return;
      questions.unshift({ id: Date.now().toString(), values });
      inputs.forEach((input) => (input.value = ""));
      persistAndRender();
    });
    render();
  }

  function initSimpleListCrud(config) {
    const page = location.pathname.split("/").pop();
    if (page !== config.page) return;

    const key = pageKey(config.key);
    let records = load(key, config.initial);
    const main = document.querySelector("main");
    if (!main) return;

    const card = document.createElement("div");
    card.style.cssText = "background:var(--card);padding:16px;border-radius:10px;border:1px solid rgba(15,23,42,0.03);margin-bottom:16px;overflow:hidden";
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px">
        <strong>${config.title}</strong>
        <button class="btn" type="button">${config.newLabel}</button>
      </div>
      <div style="overflow:auto">
        <table>
          <thead>
            <tr>${config.fields.map((field) => `<th>${field.label}</th>`).join("")}<th class="actions">ACOES</th></tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    `;

    const anchor = main.querySelector(config.afterSelector || ".header");
    if (anchor) anchor.after(card);
    else main.prepend(card);

    const tbody = card.querySelector("tbody");
    const listButton = card.querySelector("button");
    const pageButton = Array.from(main.querySelectorAll("button")).find((button) => {
      return button !== listButton && normalize(button.textContent).includes(normalize(config.pageButton || ""));
    });

    function persistAndRender() {
      save(key, records);
      render();
    }

    function openRecord(record) {
      openModal(record ? "Editar registro" : config.newLabel, config.fields, record ? record.values : {}, (values) => {
        if (record) {
          record.values = values;
        } else {
          records.unshift({ id: Date.now().toString(), values });
        }
        persistAndRender();
      });
    }

    function render() {
      tbody.innerHTML = "";
      if (!records.length) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td class="crud-empty" colspan="${config.fields.length + 1}">Nenhum registro cadastrado.</td>`;
        tbody.appendChild(tr);
        return;
      }
      records.forEach((record) => {
        const tr = document.createElement("tr");
        config.fields.forEach((field) => tr.appendChild(renderCell(field.label, record.values[field.name])));
        const actions = document.createElement("td");
        actions.className = "actions";
        actions.innerHTML = `
          <div class="crud-table-actions">
            <button class="actionBtn" type="button" title="Editar"><i class="mdi mdi-pencil-outline"></i></button>
            <button class="actionBtn delete" type="button" title="Excluir"><i class="mdi mdi-delete-outline"></i></button>
          </div>
        `;
        actions.querySelector(".actionBtn:not(.delete)").addEventListener("click", () => openRecord(record));
        actions.querySelector(".delete").addEventListener("click", () => {
          if (!confirm("Excluir este registro?")) return;
          records = records.filter((item) => item.id !== record.id);
          persistAndRender();
        });
        tr.appendChild(actions);
        tbody.appendChild(tr);
      });
    }

    listButton.addEventListener("click", () => openRecord(null));
    if (pageButton) {
      pageButton.type = "button";
      pageButton.addEventListener("click", (event) => {
        event.preventDefault();
        openRecord(null);
      });
    }
    render();
  }

  function initSpecialCrudLists() {
    initSimpleListCrud({
      page: "prova.html",
      key: "assessments",
      title: "Provas cadastradas",
      newLabel: "Nova Prova",
      pageButton: "nova prova",
      afterSelector: ".header",
      fields: [
        { label: "PROVA", name: "prova" },
        { label: "DISCIPLINA", name: "disciplina" },
        { label: "ANO/SERIE", name: "serie" },
        { label: "CICLO", name: "ciclo" },
        { label: "QUESTOES", name: "questoes" },
        { label: "STATUS", name: "status" }
      ],
      initial: [
        { id: "prova-1", values: { prova: "Lingua Portuguesa - 9o Ano", disciplina: "Lingua Portuguesa", serie: "9o Ano", ciclo: "2026.1", questoes: "20", status: "Aplicada" } },
        { id: "prova-2", values: { prova: "Matematica - 8o Ano", disciplina: "Matematica", serie: "8o Ano", ciclo: "2026.1", questoes: "20", status: "Pendente" } }
      ]
    });

    initSimpleListCrud({
      page: "gabarito.html",
      key: "answer-sheets",
      title: "Gabaritos lancados",
      newLabel: "Novo Gabarito",
      pageButton: "enviar",
      afterSelector: ".header",
      fields: [
        { label: "ALUNO", name: "aluno" },
        { label: "MATRICULA", name: "matricula" },
        { label: "PROVA", name: "prova" },
        { label: "ACERTOS", name: "acertos" },
        { label: "STATUS", name: "status" }
      ],
      initial: [
        { id: "gab-1", values: { aluno: "Aluno A", matricula: "2026001234", prova: "Lingua Portuguesa - 9o Ano", acertos: "18/20", status: "Corrigido" } },
        { id: "gab-2", values: { aluno: "Aluno B", matricula: "2026001235", prova: "Lingua Portuguesa - 9o Ano", acertos: "15/20", status: "Corrigido" } }
      ]
    });
  }

  function initPrintButtons() {
    Array.from(document.querySelectorAll("button")).forEach((button) => {
      const text = normalize(button.textContent);
      if (text.includes("exportar pdf") || text === "pdf" || text.includes("gerar pdf")) {
        button.type = "button";
        button.addEventListener("click", (event) => {
          event.preventDefault();
          window.print();
        });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("table").forEach(initTableCrud);
    initSpecialCrudLists();
    initQuestionCrud();
    initQuestionFormCrud();
    initPrintButtons();
  });
})();
