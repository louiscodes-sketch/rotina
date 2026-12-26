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

// ===== REPETIÇÃO =====
// Responde: esta tarefa acontece nesta data?
function aconteceEm(tarefa, data) {
  if (data < tarefa.data) return false; // ainda não começou
  if (tarefa.repetir === "diaria") return true;
  if (tarefa.repetir === "semanal") {
    return tarefa.dias.includes(new Date(data + "T00:00").getDay());
  }
  if (tarefa.repetir === "intervalo") {
    // Quantos dias se passaram desde o início (86400000 = 1 dia em milissegundos)
    const passados = Math.round((new Date(data + "T00:00") - new Date(tarefa.data + "T00:00")) / 86400000);
    return passados % tarefa.intervalo === 0;
  }
  return data === tarefa.data; // tarefa única (inclusive as que você já tinha)
}

// Texto que explica a repetição na lista
function textoRepeticao(tarefa) {
  const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  if (tarefa.repetir === "diaria") return " · 🔁 todo dia";
  if (tarefa.repetir === "semanal") {
    return " · 🔁 semanal: " + tarefa.dias.map(function (n) { return nomes[n]; }).join(", ");
  }
  if (tarefa.repetir === "intervalo") return " · 🔁 a cada " + tarefa.intervalo + " dia(s)";
  return "";
}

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
    if (tarefas.some(function (t) { return aconteceEm(t, data); })) botao.classList.add("tem-tarefa");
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

    // Ordena por categoria, para as iguais ficarem juntas
  const ordenadas = tarefas.slice().sort(function (a, b) {
    return a.categoria.localeCompare(b.categoria, "pt-BR");
  });

  ordenadas.forEach(function (tarefa) {
    if (!aconteceEm(tarefa, diaEscolhido)) return; // pula as que não são deste dia

    const item = document.createElement("li");
    const texto = document.createElement("div");
    const categoria = document.createElement("small");
    const apagar = document.createElement("button");
    texto.textContent = tarefa.titulo;
    categoria.textContent = tarefa.categoria + textoRepeticao(tarefa);
    apagar.textContent = "✕";
    apagar.addEventListener("click", function () {
      const repete = textoRepeticao(tarefa) !== "";
      if (!confirm(repete ? "Ela se repete. Excluir de TODOS os dias?" : "Excluir esta tarefa?")) return;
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
  mostrarCampos();
  el("janela").showModal();        // abre a janela
});

el("cancelar").addEventListener("click", function () {
  el("janela").close();
});

// Mostra só os campos que combinam com o tipo de repetição
function mostrarCampos() {
  const tipo = el("repetir").value;
  el("campo-dias").hidden = tipo !== "semanal";
  el("campo-intervalo").hidden = tipo !== "intervalo";
  el("intervalo").disabled = tipo !== "intervalo"; // campo escondido não trava o Salvar
}
el("repetir").addEventListener("change", mostrarCampos);

// "submit" acontece ao tocar em Salvar
el("formulario").addEventListener("submit", function () {
  const data = el("data").value;

  // Junta os dias marcados; se nenhum, usa o dia da semana da data
  const dias = [];
  document.querySelectorAll("[name=dia]:checked").forEach(function (caixa) {
    dias.push(Number(caixa.value));
  });
  if (dias.length === 0) dias.push(new Date(data + "T00:00").getDay());

  const nova = {
    id: Date.now(), // número diferente para cada tarefa
    titulo: el("texto").value,
    categoria: el("categoria").value,
    periodo: el("periodo").value,
    data: data,
    repetir: el("repetir").value,
    dias: dias,
    intervalo: Math.max(1, Number(el("intervalo").value) || 1) // nunca menor que 1
  };
  tarefas.push(nova);
  salvar();

  // Pula para o primeiro dia em que a tarefa acontece
  const d = new Date(data + "T00:00");
  while (!aconteceEm(nova, paraTexto(d))) d.setDate(d.getDate() + 1);
  diaEscolhido = paraTexto(d);
  mesVisivel = new Date(d.getFullYear(), d.getMonth(), 1);
  desenharTela();
});

desenharTela(); // desenha tudo quando o app abre
