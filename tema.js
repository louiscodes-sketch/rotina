// ===== MODO CLARO/ESCURO E CORES =====
// Este arquivo cuida só da aparência; o app.js continua cuidando das tarefas.

// Cores originais de cada modo
const PADRAO = {
  claro:  { fundo: "#f2f3fb", cartao: "#ffffff", texto: "#1d2142", destaque: "#4b55c9",
            manha: "#ffb547", tarde: "#ff7a59", noite: "#7a6ff0", "dia-todo": "#1fb3a3" },
  escuro: { fundo: "#10131f", cartao: "#1b2033", texto: "#eaecf8", destaque: "#5f6be0",
            manha: "#ffc061", tarde: "#ff8a6b", noite: "#9b92ff", "dia-todo": "#35c9b8" }
};

// Na primeira vez, segue o modo do celular ou computador
const prefereEscuro = window.matchMedia("(prefers-color-scheme: dark)").matches;
let tema = localStorage.getItem("tema") || (prefereEscuro ? "escuro" : "claro");
// Só as cores que o usuário mudou, separadas por modo
let cores = JSON.parse(localStorage.getItem("cores")) || { claro: {}, escuro: {} };

// Cores do modo atual: as originais, com as do usuário por cima
function coresAtuais() {
  return Object.assign({}, PADRAO[tema], cores[tema]);
}

// Escolhe texto preto ou branco, para continuar legível sobre a cor de destaque
function contraste(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#000000" : "#ffffff";
}

function aplicarTema() {
  const atuais = coresAtuais();
  const pagina = document.documentElement;
  // Troca o valor de cada variável usada no style.css
  for (const nome in atuais) {
    pagina.style.setProperty("--" + nome, atuais[nome]);
  }
  pagina.style.setProperty("--texto-destaque", contraste(atuais.destaque));
  pagina.style.colorScheme = tema === "escuro" ? "dark" : "light"; // campos e calendário do sistema
  el("tema").innerHTML = icone(tema === "escuro" ? "sol" : "lua");
}

// Mostra, nos seletores, as cores que estão em uso
function preencherSeletores() {
  const atuais = coresAtuais();
  document.querySelectorAll("[data-cor]").forEach(function (campo) {
    campo.value = atuais[campo.dataset.cor];
  });
  el("nome-tema").textContent = tema;
}

function guardarCores() {
  localStorage.setItem("cores", JSON.stringify(cores));
  aplicarTema();
}

el("tema").addEventListener("click", function () {
  tema = tema === "claro" ? "escuro" : "claro";
  localStorage.setItem("tema", tema);
  aplicarTema();
});

el("abrir-cores").addEventListener("click", function () {
  preencherSeletores();
  el("janela-cores").showModal();
});

document.querySelectorAll("[data-cor]").forEach(function (campo) {
  campo.addEventListener("input", function () { // a cada cor escolhida
    cores[tema][campo.dataset.cor] = campo.value;
    guardarCores();
  });
});

el("padrao").addEventListener("click", function () {
  cores[tema] = {}; // esquece as escolhas deste modo
  guardarCores();
  preencherSeletores();
});

el("fechar-cores").addEventListener("click", function () {
  el("janela-cores").close();
});

aplicarTema();
