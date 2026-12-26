// ===== 1. BANCO DE DADOS (guardado no próprio aparelho) =====
// localStorage só guarda texto. JSON.parse transforma o texto em lista.
// Se ainda não há nada salvo, começa com uma lista vazia: []
let tarefas = JSON.parse(localStorage.getItem("tarefas")) || [];

function salvar() {
  localStorage.setItem("tarefas", JSON.stringify(tarefas)); // lista vira texto
}

// Atalho para achar um elemento da página pelo id
function el(id) {
  return document.getElementById(id);
}

// ===== 2. DATAS =====
// Transforma uma data em "ano-mês-dia", o mesmo formato do campo Data
function paraTexto(d) {
  const mes = String(d.getMonth() + 1).padStart(2, "0"); // janeiro é 0, por isso +1
  const dia = String(d.getDate()).padStart(2, "0");      // 5 vira "05"
  return d.getFullYear() + "-" + mes + "-" + dia;
}

const hoje = new Date();
let diaEscolhido = paraTexto(hoje);
let mesVisivel = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

// ===== 3. CALENDÁRIO =====
function desenharCalendario() {
  const ano = mesVisivel.getFullYear();
  const mes = mesVisivel.getMonth();
  el("nome-mes").textContent = mesVisivel.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  el("calendario").innerHTML = ""; // apaga o mês anterior antes de desenhar

  // Espaços vazios antes do dia 1, para ele cair na coluna certa
  const vazios = (mesVisivel.getDay() + 6) % 7;
  for (let i = 0; i < vazios; i++) {
    el("calendario").append(document.createElement("span"));
  }

  // O "dia 0" do mês seguinte é o último dia deste mês
  const totalDias = new Date(ano, mes + 1, 0).getDate();
  for (let n = 1; n <= totalDias; n++) {
    const data = paraTexto(new Date(ano, mes, n));
    const botao = document.createElement("button");
    botao.textContent = n;
    if (data === paraTexto(hoje)) botao.classList.add("hoje");
    if (data === diaEscolhido) botao.classList.add("selecionado");
    if (tarefas.some(function (t) { return t.data === data; })) botao.classList.add("tem-tarefa");
    botao.addEventListener("click", function () {
      diaEscolhido = data;
      desenharTela();
    });
    el("calendario").append(botao);
  }
}

// ===== 4. TAREFAS DO DIA ESCOLHIDO =====
function desenharTarefas() {
  const d = new Date(diaEscolhido + "T00:00"); // T00:00 = meia-noite no seu fuso
  el("titulo-dia").textContent = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  // Esvazia as quatro listas para não repetir tarefas
  ["manha", "tarde", "noite", "dia-todo"].forEach(function (id) {
    el(id).innerHTML = "";
  });

  tarefas.forEach(function (tarefa) {
    if (tarefa.data !== diaEscolhido) return; // pula as de outros dias

    const item = document.createElement("li");
    const texto = document.createElement("div");
    const categoria = document.createElement("small");
    const apagar = document.createElement("button");
    texto.textContent = tarefa.titulo;
    categoria.textContent = tarefa.categoria;
    apagar.textContent = "✕";
    apagar.addEventListener("click", function () {
      if (!confirm("Excluir esta tarefa?")) return;
      // Mantém todas, menos a que tem este id
      tarefas = tarefas.filter(function (t) { return t.id !== tarefa.id; });
      salvar();
      desenharTela();
    });
    texto.append(categoria);
    item.append(texto, apagar);
    el(tarefa.periodo).append(item); // vai para a lista do período certo
  });
}

function desenharTela() {
  desenharCalendario();
  desenharTarefas();
}

// ===== 5. O QUE CADA BOTÃO FAZ =====
el("anterior").addEventListener("click", function () {
  mesVisivel.setMonth(mesVisivel.getMonth() - 1);
  desenharCalendario();
});

el("proximo").addEventListener("click", function () {
  mesVisivel.setMonth(mesVisivel.getMonth() + 1);
  desenharCalendario();
});

el("nova").addEventListener("click", function () {
  el("formulario").reset();        // limpa o que foi digitado antes
  el("data").value = diaEscolhido; // já vem com o dia escolhido
  el("janela").showModal();        // abre a janela
});

el("cancelar").addEventListener("click", function () {
  el("janela").close();
});

// "submit" acontece ao tocar em Salvar
el("formulario").addEventListener("submit", function () {
  tarefas.push({
    id: Date.now(), // número diferente para cada tarefa
    titulo: el("texto").value,
    categoria: el("categoria").value,
    periodo: el("periodo").value,
    data: el("data").value
  });
  salvar();
  diaEscolhido = el("data").value;
  mesVisivel = new Date(diaEscolhido + "T00:00");
  mesVisivel.setDate(1);
  desenharTela();
});

desenharTela(); // desenha tudo quando o app abre
