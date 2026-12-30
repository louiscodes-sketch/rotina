// ===== 1. BANCO DE DADOS (guardado no próprio aparelho) =====
// localStorage só guarda texto. JSON.parse transforma o texto em lista.
// Se ainda não há nada salvo, começa com uma lista vazia: []
let tarefas = JSON.parse(localStorage.getItem("tarefas")) || [];

function salvar() {
  localStorage.setItem("tarefas", JSON.stringify(tarefas)); // lista vira texto
}

// ===== CATEGORIAS (o usuário pode criar e excluir) =====
const PERIODOS_PADRAO = [ // cor "" = usa a cor do tema
  { id: "manha", nome: "Manhã", icone: "nascer", cor: "" },
  { id: "tarde", nome: "Tarde", icone: "sol", cor: "" },
  { id: "noite", nome: "Noite", icone: "lua", cor: "" },
  { id: "dia-todo", nome: "Dia todo", icone: "calendario", cor: "" }
];
let periodos = JSON.parse(localStorage.getItem("periodos")) ||
  PERIODOS_PADRAO.map(function (p) { return Object.assign({}, p); }); // cópias

const CATEGORIAS_PADRAO = ["Estudos", "Exercícios", "Higiene", "Trabalho", "Lazer", "Compromissos", "Outros"];
// slice() faz uma cópia, para a lista padrão nunca ser alterada
let categorias = JSON.parse(localStorage.getItem("categorias")) || CATEGORIAS_PADRAO.slice();

function salvarCategorias() {
  localStorage.setItem("categorias", JSON.stringify(categorias));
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

let editando = null; // id da tarefa em edição (null = criando uma nova)
const hoje = new Date();
let diaEscolhido = paraTexto(hoje);
let mesVisivel = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

// ===== REPETIÇÃO =====
// Responde: esta tarefa acontece nesta data?
function aconteceEm(tarefa, data) {
  if (data < tarefa.data) return false; // ainda não começou
  if (textoRepeticao(tarefa) && tarefa.dataFim && data > tarefa.dataFim) return false; // já terminou
  // Evitar não acumula: vale só no próprio dia
  if (negativa(tarefa)) return textoRepeticao(tarefa) ? programada(tarefa, data) : data === tarefa.data;
  if (textoRepeticao(tarefa)) {
    if (programada(tarefa, data)) return true;
    // Não é dia marcado: mostra a data anterior se ficou pendente (até hoje)
    if (data > paraTexto(new Date())) return false;
    const dia = ocorrencia(tarefa, data);
    if (!dia) return false;
    const resolvida = estaFeita(tarefa, dia) || foiPulada(tarefa, dia) || falhou(tarefa, dia);
    const resolvidaEm = (tarefa.resolvidas || {})[dia] || (resolvida ? dia : "");
    return !resolvidaEm || data <= resolvidaEm;
  }
  // Tarefa única: passa para os dias seguintes (até hoje) enquanto não for concluída
  const hojeTexto = paraTexto(new Date());
  let ate = tarefa.data > hojeTexto ? tarefa.data : hojeTexto;
  if (tarefa.dataFim && tarefa.dataFim > ate) ate = tarefa.dataFim; // com prazo, aparece até ele
  if (data > ate) return false;
  return data === tarefa.data || !tarefa.concluidaEm || data <= tarefa.concluidaEm;
}

// A data é um dos dias marcados desta tarefa?
function programada(tarefa, data) {
  if (data < tarefa.data || (tarefa.dataFim && data > tarefa.dataFim)) return false;
  if (tarefa.repetir === "diaria") return true;
  if (tarefa.repetir === "semanal") return tarefa.dias.includes(new Date(data + "T00:00").getDay());
  const passados = Math.round((new Date(data + "T00:00") - new Date(tarefa.data + "T00:00")) / 86400000);
  return passados % tarefa.intervalo === 0; // a cada X dias
}

// Qual data marcada vale neste dia: a própria ou a última antes dela
function ocorrencia(tarefa, data) {
  const d = new Date(data + "T00:00");
  for (let i = 0; i < 400 && paraTexto(d) >= tarefa.data; i++) {
    if (programada(tarefa, paraTexto(d))) return paraTexto(d);
    d.setDate(d.getDate() - 1);
  }
  return null;
}

function foiPulada(tarefa, data) {
  return (tarefa.puladas || {})[chaveDe(tarefa, data)] !== undefined;
}

// ===== EVITAR (tarefas negativas) E FALHAS =====
function negativa(tarefa) {
  return tarefa.tipo === "max-vezes" || tarefa.tipo === "max-tempo";
}
function passouLimite(tarefa, data) {
  if (tarefa.tipo === "max-vezes") return ((tarefa.feitas || {})[chaveDe(tarefa, data)] || 0) > tarefa.limite;
  if (tarefa.tipo === "max-tempo") return segundos(tarefa, data) > tarefa.limite * 60;
  return false;
}
function falhaMarcada(tarefa, data) {
  return (tarefa.falhas || {})[chaveDe(tarefa, data)] !== undefined;
}
function falhou(tarefa, data) {
  return falhaMarcada(tarefa, data) || passouLimite(tarefa, data);
}
// Evitar é cumprida quando o dia acaba sem passar do limite
function cumprida(tarefa, data) {
  return data < paraTexto(new Date()) && !falhou(tarefa, data) && !foiPulada(tarefa, data);
}

function pararCronometro(tarefa) {
  if (!tarefa.rodando) return;
  const k = tarefa.rodando.data;
  tarefa.tempos = tarefa.tempos || {};
  tarefa.tempos[k] = segundos(tarefa, k);
  delete tarefa.rodando;
}

function marcarFalha(tarefa) {
  abrirAviso({ titulo: "Marcar como falha", texto: "Se quiser, anote o que aconteceu.", nota: "", botao: "Falhar", perigo: true,
    aoConfirmar: function (campo, cor, numero, motivo) {
      pararCronometro(tarefa);
      tarefa.falhas = tarefa.falhas || {};
      tarefa.falhas[chaveDe(tarefa, diaEscolhido)] = motivo;
      if (tarefa.puladas) delete tarefa.puladas[chaveDe(tarefa, diaEscolhido)];
      salvarAcao(tarefa);
    } });
}
function desfazerFalha(tarefa) {
  delete tarefa.falhas[chaveDe(tarefa, diaEscolhido)];
  salvarAcao(tarefa);
}

// Anota em que dia a tarefa foi resolvida (feita ou pulada), ou desfaz
function salvarAcao(tarefa) {
  if (textoRepeticao(tarefa)) {
    const dia = chaveDe(tarefa, diaEscolhido);
    tarefa.resolvidas = tarefa.resolvidas || {};
    if (estaFeita(tarefa, diaEscolhido) || foiPulada(tarefa, diaEscolhido) || falhou(tarefa, diaEscolhido)) {
      tarefa.resolvidas[dia] = tarefa.resolvidas[dia] || diaEscolhido;
    } else {
      delete tarefa.resolvidas[dia];
    }
  }
  salvar();
  desenharTela();
}

function pular(tarefa) {
  abrirAviso({ titulo: "Pular tarefa", texto: "Se quiser, anote por que não foi feita.", nota: "", botao: "Pular",
    aoConfirmar: function (campo, cor, numero, motivo) {
      tarefa.puladas = tarefa.puladas || {};
      tarefa.puladas[chaveDe(tarefa, diaEscolhido)] = motivo;
      pararCronometro(tarefa);
      if (tarefa.falhas) delete tarefa.falhas[chaveDe(tarefa, diaEscolhido)];
      salvarAcao(tarefa);
    } });
}

function desfazerPulo(tarefa) {
  delete tarefa.puladas[chaveDe(tarefa, diaEscolhido)];
  salvarAcao(tarefa);
}

// Texto que explica a repetição na lista
function textoRepeticao(tarefa) {
  const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  if (tarefa.repetir === "diaria") return " · todo dia";
  if (tarefa.repetir === "semanal") {
    return " · semanal: " + tarefa.dias.map(function (n) { return nomes[n]; }).join(", ");
  }
  if (tarefa.repetir === "intervalo") return " · a cada " + tarefa.intervalo + " dia(s)";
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
    if (data === paraTexto(new Date())) botao.classList.add("hoje");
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
// Botão ⋮ com Editar e Excluir: serve para tarefas e categorias
function menuDeOpcoes(rotulo, aoEditar, aoExcluir) {
  const editar = document.createElement("button");
  editar.textContent = "Editar";
  editar.addEventListener("click", aoEditar);

  const apagar = document.createElement("button");
  apagar.textContent = "Excluir";
  apagar.addEventListener("click", aoExcluir);

  // Menu com as duas opções; começa escondido
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.hidden = true;
  menu.append(editar, apagar);

  const pontos = document.createElement("button");
  pontos.textContent = "⋮";
  pontos.setAttribute("aria-label", rotulo);
  pontos.addEventListener("click", function (evento) {
    evento.stopPropagation(); // este toque não deve chegar à página, que fecha os menus
    const estavaFechado = menu.hidden;
    fecharMenus();
    menu.hidden = !estavaFechado;
    menu.classList.remove("acima");
    // Se o menu passar da parte visível (ou ficar atrás da barra), abre para cima
    if (!menu.hidden && menu.getBoundingClientRect().bottom > window.innerHeight - 90) menu.classList.add("acima");
  });

  const acoes = document.createElement("div");
  acoes.className = "acoes";
  acoes.append(pontos, menu);
  return acoes;
}

// O menu de uma tarefa
function criarMenu(tarefa, noDia) {
  const acoes = menuDeOpcoes("Opções da tarefa", function () {
    abrirFormulario(tarefa);
  }, function () {
    const repete = textoRepeticao(tarefa) !== "";
    abrirAviso({
      titulo: "Excluir tarefa?",
      texto: tarefa.titulo + (repete ? " se repete e será apagada de todos os dias." : " será apagada."),
      botao: "Excluir", perigo: true,
      aoConfirmar: function () {
        // Mantém todas, menos a que tem este id
        tarefas = tarefas.filter(function (t) { return t.id !== tarefa.id; });
        salvar();
        desenharTela();
      }
    });
  });
  if (noDia) { // na tela do dia, o menu também pula a tarefa
    if (textoRepeticao(tarefa)) {
      const estatisticas = document.createElement("button");
      estatisticas.textContent = "Estatísticas";
      estatisticas.addEventListener("click", function () { abrirEstatisticas(tarefa.id); });
      acoes.querySelector(".menu").prepend(estatisticas);
    }
    const registrada = falhaMarcada(tarefa, diaEscolhido);
    const falhar = document.createElement("button");
    falhar.textContent = registrada ? "Desfazer falha" : "Falhar";
    falhar.addEventListener("click", function () { (registrada ? desfazerFalha : marcarFalha)(tarefa); });
    acoes.querySelector(".menu").prepend(falhar);
    const botao = document.createElement("button");
    const pulada = foiPulada(tarefa, diaEscolhido);
    botao.textContent = pulada ? "Desfazer pulo" : "Pular";
    botao.addEventListener("click", function () { (pulada ? desfazerPulo : pular)(tarefa); });
    acoes.querySelector(".menu").prepend(botao);
  }
  return acoes;
}

function desenharTarefas() {
  const d = new Date(diaEscolhido + "T00:00"); // T00:00 = meia-noite no seu fuso
  el("titulo-dia").textContent = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  criarSecoes(); // recria os cartões dos períodos, vazios

  // Só as tarefas deste dia
  const doDia = tarefas.filter(function (t) { return aconteceEm(t, diaEscolhido); });
  // Anota a prioridade mais alta de cada categoria em cada período
  const urgencia = {};
  doDia.forEach(function (t) {
    const grupo = t.periodo + t.categoria;
    urgencia[grupo] = Math.min(urgencia[grupo] || 9, nivel(t));
  });
  // Categorias ficam juntas (a mais urgente primeiro); dentro delas, prioridade e horário
  const ordenadas = doDia.sort(function (a, b) {
    return urgencia[a.periodo + a.categoria] - urgencia[b.periodo + b.categoria] ||
      a.categoria.localeCompare(b.categoria, "pt-BR") ||
      nivel(a) - nivel(b) ||
      (a.hora || a.fim || "99").localeCompare(b.hora || b.fim || "99");
  });

  ordenadas.forEach(function (tarefa) {
    if (!aconteceEm(tarefa, diaEscolhido)) return; // pula as que não são deste dia

    const item = document.createElement("li");
    const texto = document.createElement("div");
    const categoria = document.createElement("small");
    const nome = document.createElement("span");
    nome.textContent = tarefa.titulo;
    if (tarefa.prioridade) item.classList.add("prio-" + tarefa.prioridade);
    categoria.textContent = textoPrioridade(tarefa) + (textoHorario(tarefa) ? textoHorario(tarefa) + " · " : "") + (tarefa.categoria || "Sem categoria") + textoRepeticao(tarefa);
    const acoes = criarMenu(tarefa, true);
    // ---- O que já foi feito NO DIA ESCOLHIDO (é o histórico) ----
    const tipo = tarefa.tipo || "simples"; // tarefas antigas são simples
    const registro = (tarefa.feitas || {})[chaveDe(tarefa, diaEscolhido)];
    const marcados = Array.isArray(registro) ? registro : []; // itens da lista já feitos
    let total = tipo === "vezes" ? tarefa.vezes : 1;
    let feitos = typeof registro === "number" ? Math.min(registro, total) : 0;
    if (tipo === "lista") {
      total = tarefa.itens.length;
      feitos = tarefa.itens.filter(function (i) { return marcados.includes(i); }).length;
    }
    if (tarefa.dataFim) categoria.textContent += " · até " + diaMes(tarefa.dataFim);
    const porTempo = metaAtingida(tarefa, diaEscolhido);
    const concluida = negativa(tarefa) ? cumprida(tarefa, diaEscolhido) : porTempo || feitos === total;

    // Atrasada: única que veio de um dia anterior, ou horário que já passou
    const unica = !textoRepeticao(tarefa);
    const dataLimite = unica ? tarefa.dataFim || tarefa.data : chaveDe(tarefa, diaEscolhido); // prazo
    const veioDeAntes = diaEscolhido > dataLimite;
    const pulada = foiPulada(tarefa, diaEscolhido);
    const falha = falhou(tarefa, diaEscolhido);
    const prazo = tarefa.fim || tarefa.hora;
    const limite = new Date(dataLimite + "T" + prazo);
    // Ex.: 22:00 até 06:00 termina no dia seguinte
    if (tarefa.fim && tarefa.hora && tarefa.fim < tarefa.hora) limite.setDate(limite.getDate() + 1);
    const atrasada = !concluida && !pulada && !falha && !negativa(tarefa) && (veioDeAntes || (Boolean(prazo) && limite < new Date()));
    if (atrasada) {
      item.classList.add("atrasada");
      categoria.textContent += " · Atrasada" + (veioDeAntes ? " desde " + diaMes(dataLimite) : "");
    }

    // Botão redondo: ○ simples, 1/3 com contagem, ✓ concluída
    const feito = document.createElement("button");
    feito.className = "feito";
    feito.setAttribute("aria-label", "Marcar como feita");
    const vezesHoje = typeof registro === "number" ? registro : 0;
    feito.textContent = concluida ? "✓" : (tipo === "simples" || tipo === "max-tempo" ? "" : tipo === "max-vezes" ? vezesHoje + "/" + tarefa.limite : feitos + "/" + total);
    feito.addEventListener("click", function () {
      if (pulada) return desfazerPulo(tarefa);
      if (falhaMarcada(tarefa, diaEscolhido)) return desfazerFalha(tarefa);
      if (tipo === "max-vezes") return marcar(tarefa, falha ? 0 : vezesHoje + 1); // soma 1; falhou, zera
      if (tipo === "max-tempo") return abrirAviso({ titulo: "Tarefa a evitar", texto: "Ela se cumpre sozinha se o dia acabar sem passar do limite." });
      if (porTempo) {
        abrirAviso({ titulo: "Meta batida", texto: "Para desfazer, use Zerar ou Digitar." });
        return;
      }
      if (tipo === "lista") {
        marcar(tarefa, concluida ? [] : tarefa.itens.slice()); // marca ou desmarca tudo
      } else {
        marcar(tarefa, concluida ? 0 : feitos + 1); // soma 1; se já concluiu, zera
      }
    });

    texto.className = "texto";
    nome.className = "nome";
    texto.append(nome, categoria);

    // Uma caixinha para cada atividade da lista
    if (tipo === "lista") {
      tarefa.itens.forEach(function (atividade) {
        const linha = document.createElement("label");
        linha.className = "item-lista";
        const caixa = document.createElement("input");
        caixa.type = "checkbox";
        caixa.checked = marcados.includes(atividade);
        caixa.addEventListener("change", function () {
          const outros = marcados.filter(function (i) { return i !== atividade; });
          marcar(tarefa, caixa.checked ? outros.concat(atividade) : outros);
        });
        const rotulo = document.createElement("span");
        rotulo.textContent = atividade;
        linha.append(caixa, rotulo);
        texto.append(linha);
      });
    }

    const notaDoDia = (tarefa.notas || {})[diaEscolhido];
    if (notaDoDia) {
      const nota = document.createElement("p");
      nota.className = "nota";
      nota.textContent = notaDoDia;
      texto.append(nota);
    }
    if (tarefa.cronometro) texto.append(criarCronometro(tarefa));

    if (concluida) { // marca a tarefa como feita
      item.classList.add("concluida");
      const resolvidaEm = unica ? tarefa.concluidaEm : (tarefa.resolvidas || {})[chaveDe(tarefa, diaEscolhido)];
      const outroDia = resolvidaEm && resolvidaEm !== diaEscolhido;
      categoria.textContent += (negativa(tarefa) ? " · Cumprida" : " · Feita") + (outroDia ? " em " + diaMes(resolvidaEm) : "");
    }
    if (negativa(tarefa)) {
      categoria.textContent += " · Evitar: máx. " + (tipo === "max-vezes" ? tarefa.limite + "x" : textoMinutos(tarefa.limite));
      if (!concluida && !falha && !pulada) item.classList.add("evitando");
    }
    if (falha) {
      item.classList.add("falhou");
      feito.textContent = "✕";
      categoria.textContent += " · Falha";
      const relato = (tarefa.falhas || {})[chaveDe(tarefa, diaEscolhido)];
      if (relato) {
        const p = document.createElement("p");
        p.className = "nota";
        p.textContent = "Motivo: " + relato;
        texto.append(p);
      }
    }
    if (pulada) {
      item.classList.add("pulada");
      feito.textContent = "–";
      categoria.textContent += " · Pulada";
      const motivo = tarefa.puladas[chaveDe(tarefa, diaEscolhido)];
      if (motivo) {
        const p = document.createElement("p");
        p.className = "nota";
        p.textContent = "Motivo: " + motivo;
        texto.append(p);
      }
    }
    emEtiquetas(categoria);
    if (tarefa.prioridade) categoria.firstChild.className = "chip-" + tarefa.prioridade;
    item.dataset.id = tarefa.id;
    item.append(feito, texto, acoes);
    (el("p-" + tarefa.periodo) || el("p-" + periodos[0].id)).append(item); // lista do período certo
  });
}

// Anota o que foi feito no dia escolhido e salva
function marcar(tarefa, valor) {
  if (!tarefa.feitas) tarefa.feitas = {};
  tarefa.feitas[chaveDe(tarefa, diaEscolhido)] = valor; // ex.: feitas["2026-12-26"] = 2
  salvarAcao(tarefa);
}

// Dia da nota: o que está na tela ou, se a tarefa não cai nele, o primeiro dia dela
function diaDaNota(tarefa) {
  if (aconteceEm(tarefa, diaEscolhido)) return diaEscolhido;
  const d = new Date(tarefa.data + "T00:00");
  for (let i = 0; i < 400; i++) { // limite para nunca ficar procurando para sempre
    if (aconteceEm(tarefa, paraTexto(d))) return paraTexto(d);
    d.setDate(d.getDate() + 1);
  }
  return tarefa.data;
}

// Notas antigas (uma para todos os dias) passam para o primeiro dia da tarefa
tarefas.forEach(function (t) {
  if (!t.nota) return;
  const d = new Date(t.data + "T00:00");
  while (!aconteceEm(t, paraTexto(d))) d.setDate(d.getDate() + 1);
  t.notas = t.notas || {};
  t.notas[paraTexto(d)] = t.nota;
  delete t.nota;
  salvar();
});

// "09:00–10:30", só "09:00" ou "até 10:30"
function textoHorario(tarefa) {
  if (tarefa.hora && tarefa.fim) return tarefa.hora + "–" + tarefa.fim;
  if (tarefa.fim) return "até " + tarefa.fim;
  return tarefa.hora || "";
}

// ===== TAREFAS ÚNICAS =====
// Onde guardar o progresso: por dia (recorrente) ou um só (única)
function chaveDe(tarefa, data) {
  return textoRepeticao(tarefa) ? ocorrencia(tarefa, data) || data : "unica"; // recorrente: por data marcada
}

// "2026-12-26" vira "26/12"
function diaMes(data) {
  return data.slice(8) + "/" + data.slice(5, 7);
}

// Anota o dia em que cada tarefa única foi concluída (ou desfaz)
function atualizarUnicas() {
  let mudou = false;
  tarefas.forEach(function (t) {
    if (textoRepeticao(t) || negativa(t)) return;
    const pronta = estaFeita(t, diaEscolhido) || foiPulada(t, diaEscolhido) || falhou(t, diaEscolhido);
    if (pronta && !t.concluidaEm) {
      t.concluidaEm = diaEscolhido < t.data ? t.data : diaEscolhido;
      mudou = true;
    }
    if (!pronta && t.concluidaEm) {
      delete t.concluidaEm;
      mudou = true;
    }
  });
  if (mudou) salvar();
}

// Adapta as tarefas únicas que você já tinha salvas
tarefas.forEach(function (t) {
  if (textoRepeticao(t)) return;
  let antiga = false; // tinha dados no formato antigo?
  if (t.feitas && t.feitas[t.data] !== undefined) {
    t.feitas.unica = t.feitas[t.data];
    delete t.feitas[t.data];
    antiga = true;
  }
  if (t.tempos && t.tempos.unica === undefined) {
    const soma = Object.values(t.tempos).reduce(function (x, y) { return x + y; }, 0);
    t.tempos = { unica: soma };
    antiga = true;
  }
  if (t.rodando) t.rodando.data = "unica";
  if (antiga && estaFeita(t, t.data)) t.concluidaEm = t.data;
  salvar();
});

// ===== PRIORIDADE =====
// Transforma a prioridade em número para ordenar (1 = mais urgente)
function nivel(tarefa) {
  if (tarefa.prioridade === "alta") return 1;
  if (tarefa.prioridade === "media") return 2;
  if (tarefa.prioridade === "baixa") return 3;
  return 4; // sem prioridade
}

function textoPrioridade(tarefa) {
  if (tarefa.prioridade === "alta") return "Alta · ";
  if (tarefa.prioridade === "media") return "Média · ";
  if (tarefa.prioridade === "baixa") return "Baixa · ";
  return "";
}

// ===== VISUAL =====
// Transforma "a · b · c" em etiquetas separadas
function emEtiquetas(elemento) {
  const partes = elemento.textContent.split(" · ");
  elemento.textContent = "";
  partes.forEach(function (parte) {
    const etiqueta = document.createElement("span");
    etiqueta.textContent = parte;
    elemento.append(etiqueta);
  });
}

// Quadro do topo: progresso do dia e a hora atual (sol ou lua)
function atualizarResumo() {
  const total = document.querySelectorAll("section li:not(.pulada):not(.evitando)").length;
  const feitas = document.querySelectorAll("section li.concluida").length;
  el("contagem").textContent = total === 0 ? "Nada planejado para este dia"
    : feitas === total ? "Tudo feito!" : feitas + " de " + total + " feitas";
  el("progresso").style.width = (total ? (feitas / total) * 100 : 0) + "%";
  const h = new Date().getHours();
  el("resumo").dataset.periodo = h >= 5 && h < 12 ? "manha" : h >= 12 && h < 18 ? "tarde" : "noite";
}

// ===== ÍCONES (desenhos em SVG) =====
const ICONES = {
  menu: "M4 6h16M4 12h16M4 18h16", mais: "M12 5v14M5 12h14",
  sol: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
  lua: "M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z",
  nascer: "M3 19h18M7 19a5 5 0 0110 0M12 5v6M9 8l3-3 3 3",
  calendario: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4",
  lista: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  etiqueta: "M4 12V4h8l8 8-8 8zM8 8h.01",
  barras: "M4 20v-9M10 20V4M16 20v-6M21 20H3",
  relogio: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2",
  cores: "M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.500 6-11 6-11z"
};
function icone(nome) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONES[nome] + '"/></svg>';
}
document.querySelectorAll("[data-icone]").forEach(function (e) {
  e.insertAdjacentHTML("afterbegin", icone(e.dataset.icone));
});

// ===== JANELA DE CONFIRMAÇÃO =====
let aoConfirmar = null; // o que fazer se a pessoa confirmar

function abrirAviso(op) {
  el("aviso-titulo").textContent = op.titulo;
  el("aviso-texto").textContent = op.texto || "";
  el("aviso-campo").hidden = op.campo === undefined;
  el("aviso-campo").value = op.campo || "";
  el("aviso-cor").hidden = op.cor === undefined;
  el("aviso-cor").value = op.cor || "#000000";
  el("aviso-numero").hidden = op.numero === undefined;
  el("aviso-numero").value = op.numero || 1;
  el("aviso-nota").hidden = op.nota === undefined;
  el("aviso-nota").value = op.nota || "";
  el("aviso-sim").textContent = op.botao || "Entendi";
  el("aviso-sim").classList.toggle("perigo", Boolean(op.perigo));
  el("aviso-nao").hidden = !op.aoConfirmar; // aviso simples não tem Cancelar
  aoConfirmar = op.aoConfirmar || null;
  el("janela-aviso").showModal();
}
el("aviso-sim").addEventListener("click", function () {
  el("janela-aviso").close();
  if (aoConfirmar) aoConfirmar(el("aviso-campo").value.trim(), el("aviso-cor").value, Number(el("aviso-numero").value), el("aviso-nota").value.trim());
});
el("aviso-nao").addEventListener("click", function () { el("janela-aviso").close(); });

// ===== BARRA LATERAL =====
function abrirLateral(aberta) {
  el("lateral").classList.toggle("aberta", aberta);
  el("fundo-lateral").hidden = !aberta;
}
el("abrir-menu").addEventListener("click", function () { abrirLateral(true); });
el("fundo-lateral").addEventListener("click", function () { abrirLateral(false); });
el("lateral").addEventListener("click", function (evento) {
  if (evento.target.closest("button")) abrirLateral(false);
});
el("ir-hoje").addEventListener("click", function () {
  diaEscolhido = paraTexto(new Date());
  mesVisivel = new Date(diaEscolhido + "T00:00");
  mesVisivel.setDate(1);
  desenharTela();
});

// Soma o tempo registrado de uma tarefa em todos os dias
function tempoTotal(tarefa) {
  const datas = Object.keys(tarefa.tempos || {});
  if (tarefa.rodando && !datas.includes(tarefa.rodando.data)) datas.push(tarefa.rodando.data);
  return datas.reduce(function (soma, d) { return soma + segundos(tarefa, d); }, 0);
}

function desenharNumeros() {
  const hojeTexto = paraTexto(new Date());
  const doDia = tarefas.filter(function (t) { return aconteceEm(t, hojeTexto) && !foiPulada(t, hojeTexto) && (!negativa(t) || falhou(t, hojeTexto)); });
  const feitas = doDia.filter(function (t) { return estaFeita(t, hojeTexto); }).length;
  const atrasadas = tarefas.filter(function (t) {
    if (!textoRepeticao(t)) return !negativa(t) && !t.concluidaEm && (t.dataFim || t.data) < hojeTexto;
    return aconteceEm(t, hojeTexto) && chaveDe(t, hojeTexto) < hojeTexto && !estaFeita(t, hojeTexto) && !foiPulada(t, hojeTexto) && !falhou(t, hojeTexto);
  }).length;
  const recorrentes = tarefas.filter(function (t) { return textoRepeticao(t); }).length;

  el("numeros").innerHTML = "";
  [["Feitas hoje", feitas + " de " + doDia.length], ["Atrasadas", atrasadas],
   ["Recorrentes", recorrentes]].forEach(function (par) {
    const linha = document.createElement("div");
    const nome = document.createElement("dt");
    const valor = document.createElement("dd");
    nome.textContent = par[0];
    valor.textContent = par[1];
    linha.append(nome, valor);
    el("numeros").append(linha);
  });
  desenharResumoMetas();
}

// ===== PERÍODOS (criar, editar, excluir) =====
function corDoPeriodo(p) {
  return p.cor || "var(--" + p.id + ")";
}
function nomeDoPeriodo(id) {
  const p = periodos.find(function (x) { return x.id === id; });
  return p ? p.nome : "";
}

// Um cartão para cada período da lista
function criarSecoes() {
  el("periodos-dia").innerHTML = "";
  periodos.forEach(function (p) {
    const secao = document.createElement("section");
    secao.style.setProperty("--cor", corDoPeriodo(p));
    const titulo = document.createElement("h3");
    titulo.innerHTML = icone(p.icone);
    titulo.append(p.nome);
    const lista = document.createElement("ul");
    lista.id = "p-" + p.id;
    secao.append(titulo, lista);
    el("periodos-dia").append(secao);
  });
}

function guardarPeriodos() {
  localStorage.setItem("periodos", JSON.stringify(periodos));
  salvar();
  desenharPeriodos();
  desenharTela();
}

function desenharPeriodos() {
  el("lista-periodos").innerHTML = "";
  periodos.forEach(function (p) {
    const item = document.createElement("li");
    const nome = document.createElement("span");
    nome.className = "ponto";
    nome.style.setProperty("--cor", corDoPeriodo(p));
    nome.textContent = p.nome;
    item.append(nome, menuDeOpcoes("Opções de " + p.nome,
      function () { editarPeriodo(p); },
      function () { excluirPeriodo(p); }));
    el("lista-periodos").append(item);
  });
}

function editarPeriodo(p) {
  const atual = p.cor || getComputedStyle(document.documentElement).getPropertyValue("--" + p.id).trim();
  abrirAviso({ titulo: "Editar período", campo: p.nome, cor: atual, botao: "Salvar", aoConfirmar: function (nome, cor) {
    if (nome) p.nome = nome;
    if (cor !== atual.toLowerCase()) p.cor = cor;
    guardarPeriodos();
  } });
}

function excluirPeriodo(p) {
  if (periodos.length === 1) {
    abrirAviso({ titulo: "É preciso ter pelo menos um período" });
    return;
  }
  const outros = periodos.filter(function (x) { return x.id !== p.id; });
  const destino = outros.find(function (x) { return x.id === "dia-todo"; }) || outros[0];
  abrirAviso({ titulo: "Excluir " + p.nome + "?", texto: "As tarefas dele vão para " + destino.nome + ".", botao: "Excluir", perigo: true,
    aoConfirmar: function () {
      periodos = outros;
      tarefas.forEach(function (t) { if (t.periodo === p.id) t.periodo = destino.id; });
      guardarPeriodos();
    } });
}

el("form-periodo").addEventListener("submit", function (evento) {
  evento.preventDefault(); // impede a página de recarregar
  const nome = el("novo-periodo").value.trim();
  if (nome) periodos.push({ id: "p" + Date.now(), nome: nome, icone: "relogio", cor: el("cor-periodo").value });
  el("form-periodo").reset();
  guardarPeriodos();
});

el("restaurar-periodos").addEventListener("click", function () {
  const proprios = periodos.filter(function (x) {
    return !PERIODOS_PADRAO.some(function (p) { return p.id === x.id; });
  });
  // os padrão voltam na ordem original; os seus ficam depois
  periodos = PERIODOS_PADRAO.map(function (p) {
    return periodos.find(function (x) { return x.id === p.id; }) || Object.assign({}, p);
  }).concat(proprios);
  guardarPeriodos();
});

el("abrir-periodos").addEventListener("click", function () {
  desenharPeriodos();
  el("janela-periodos").showModal();
});

// ===== METAS (semana, mês e ano) =====
let metas = JSON.parse(localStorage.getItem("metas")) || [];
let abaMeta = "semana";     // qual aba está aberta
let refMeta = new Date();   // uma data dentro do período mostrado

// Identifica o período: a segunda-feira da semana, "2026-12" ou "2026"
function chaveMeta(tipo, data) {
  if (tipo === "semana") {
    const d = new Date(data);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // volta até a segunda
    return paraTexto(d);
  }
  return paraTexto(data).slice(0, tipo === "mes" ? 7 : 4);
}

function nomeDaMeta(tipo, data) {
  if (tipo === "ano") return "Ano de " + data.getFullYear();
  if (tipo === "mes") return data.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const domingo = new Date(chaveMeta("semana", data) + "T00:00");
  domingo.setDate(domingo.getDate() + 6);
  return diaMes(chaveMeta("semana", data)) + " a " + diaMes(paraTexto(domingo));
}

function guardarMetas() {
  localStorage.setItem("metas", JSON.stringify(metas));
  desenharMetas();
  desenharNumeros(); // atualiza a barra lateral
}

function desenharMetas() {
  document.querySelectorAll("[data-aba]").forEach(function (b) {
    b.classList.toggle("ativa", b.dataset.aba === abaMeta);
  });
  el("nome-meta").textContent = nomeDaMeta(abaMeta, refMeta);
  el("lista-metas").innerHTML = "";
  const chave = chaveMeta(abaMeta, refMeta);

  metas.filter(function (m) { return m.tipo === abaMeta && m.chave === chave; }).forEach(function (meta) {
    const pronta = meta.feito >= meta.alvo;
    const item = document.createElement("li");
    if (pronta) item.classList.add("concluida");

    const botao = document.createElement("button"); // cada toque soma 1
    botao.className = "feito";
    botao.setAttribute("aria-label", "Marcar progresso");
    botao.textContent = pronta ? "✓" : (meta.alvo > 1 ? meta.feito + "/" + meta.alvo : "");
    botao.addEventListener("click", function () {
      meta.feito = pronta ? 0 : meta.feito + 1;
      guardarMetas();
    });

    const nome = document.createElement("span");
    nome.className = "texto nome";
    nome.textContent = meta.titulo;

    item.append(botao, nome, menuDeOpcoes("Opções da meta", function () {
      abrirAviso({ titulo: "Editar meta", campo: meta.titulo, numero: meta.alvo, botao: "Salvar",
        aoConfirmar: function (titulo, cor, alvo) {
          if (titulo) meta.titulo = titulo;
          meta.alvo = Math.max(1, alvo || 1);
          guardarMetas();
        } });
    }, function () {
      abrirAviso({ titulo: "Excluir meta?", texto: meta.titulo + " será apagada.", botao: "Excluir", perigo: true,
        aoConfirmar: function () {
          metas = metas.filter(function (m) { return m.id !== meta.id; });
          guardarMetas();
        } });
    }));
    el("lista-metas").append(item);
  });
}

// Progresso das metas atuais na barra lateral; tocar abre a aba
function desenharResumoMetas() {
  el("resumo-metas").innerHTML = "";
  [["semana", "Semana"], ["mes", "Mês"], ["ano", "Ano"]].forEach(function (par) {
    const chave = chaveMeta(par[0], new Date());
    const lista = metas.filter(function (m) { return m.tipo === par[0] && m.chave === chave; });
    const feitas = lista.filter(function (m) { return m.feito >= m.alvo; }).length;

    const botao = document.createElement("button");
    botao.className = "meta-resumo";
    const nome = document.createElement("span");
    const conta = document.createElement("span");
    const trilho = document.createElement("span");
    const barra = document.createElement("span");
    nome.textContent = par[1];
    conta.textContent = lista.length ? feitas + " de " + lista.length : "criar";
    trilho.className = "linha";
    barra.style.width = (lista.length ? (feitas / lista.length) * 100 : 0) + "%";
    trilho.append(barra);
    botao.append(nome, conta, trilho);
    botao.addEventListener("click", function () {
      abaMeta = par[0];
      refMeta = new Date();
      desenharMetas();
      el("janela-metas").showModal();
    });
    el("resumo-metas").append(botao);
  });
}

document.querySelectorAll("[data-aba]").forEach(function (b) {
  b.addEventListener("click", function () {
    abaMeta = b.dataset.aba;
    refMeta = new Date();
    desenharMetas();
  });
});

function moverMeta(passo) {
  if (abaMeta === "semana") refMeta.setDate(refMeta.getDate() + 7 * passo);
  else if (abaMeta === "mes") refMeta.setMonth(refMeta.getMonth() + passo, 1);
  else refMeta.setFullYear(refMeta.getFullYear() + passo);
  desenharMetas();
}
el("meta-anterior").addEventListener("click", function () { moverMeta(-1); });
el("meta-proximo").addEventListener("click", function () { moverMeta(1); });

el("form-meta").addEventListener("submit", function (evento) {
  evento.preventDefault();
  const titulo = el("nova-meta").value.trim();
  if (titulo) {
    metas.push({ id: Date.now(), tipo: abaMeta, chave: chaveMeta(abaMeta, refMeta), titulo: titulo,
      alvo: Math.max(1, Number(el("alvo-meta").value) || 1), feito: 0 });
  }
  el("form-meta").reset();
  guardarMetas();
});

// ===== CRONÔMETRO =====
// Guardamos a HORA em que começou: assim o tempo continua certo
// mesmo se o celular pausar a página ou o app for fechado.
function segundos(tarefa, data) {
  const k = chaveDe(tarefa, data);
  let total = (tarefa.tempos || {})[k] || 0;
  if (tarefa.rodando && tarefa.rodando.data === k) {
    total += Math.floor((Date.now() - tarefa.rodando.inicio) / 1000);
  }
  return total;
}

// 3725 segundos vira "1:02:05"
function formatar(s) {
  const min = String(Math.floor(s / 60) % 60).padStart(2, "0");
  const seg = String(s % 60).padStart(2, "0");
  return Math.floor(s / 3600) + ":" + min + ":" + seg;
}

// 45 vira "45 min", 60 vira "1h" e 90 vira "1h 30min"
function textoMinutos(min) {
  if (min < 60) return min + " min";
  const resto = min % 60;
  return Math.floor(min / 60) + "h" + (resto ? " " + resto + "min" : "");
}

function textoTempo(tarefa, data) {
  const s = segundos(tarefa, data);
  if (tarefa.tipo === "max-tempo") {
    return formatar(s) + " de no máximo " + textoMinutos(tarefa.limite) + (s > tarefa.limite * 60 ? " — passou!" : "");
  }
  if (!tarefa.meta) return formatar(s);
  return formatar(s) + " de " + textoMinutos(tarefa.meta) + (s >= tarefa.meta * 60 ? " — meta batida" : "");
}

// O tempo desta data já chegou na meta?
function metaAtingida(tarefa, data) {
  return Boolean(tarefa.cronometro) && tarefa.meta > 0 && segundos(tarefa, data) >= tarefa.meta * 60;
}

function criarCronometro(tarefa) {
  const ativo = Boolean(tarefa.rodando) && tarefa.rodando.data === chaveDe(tarefa, diaEscolhido);
  const area = document.createElement("div");
  area.className = "cronometro";

  const visor = document.createElement("span");
  visor.textContent = textoTempo(tarefa, diaEscolhido);
  if (ativo) {
    visor.className = "rodando";
    visor.dataset.id = tarefa.id;
  }

  const botao = document.createElement("button");
  botao.textContent = ativo ? "Pausar" : "Iniciar";
  botao.addEventListener("click", function () {
    // Se estava correndo (hoje ou outro dia), guarda o tempo e para
    if (tarefa.rodando) {
      const data = tarefa.rodando.data;
      tarefa.tempos = tarefa.tempos || {};
      tarefa.tempos[data] = segundos(tarefa, data);
      delete tarefa.rodando;
    }
    if (!ativo) tarefa.rodando = { data: chaveDe(tarefa, diaEscolhido), inicio: Date.now() };
    salvarAcao(tarefa);
  });

  const zerar = document.createElement("button");
  zerar.textContent = "Zerar";
  zerar.addEventListener("click", function () {
    abrirAviso({ titulo: "Zerar o tempo?", botao: "Zerar", perigo: true, aoConfirmar: function () {
      if (tarefa.tempos) delete tarefa.tempos[chaveDe(tarefa, diaEscolhido)];
      if (ativo) delete tarefa.rodando;
      salvarAcao(tarefa);
    } });
  });

  const digitar = document.createElement("button");
  digitar.textContent = "Digitar";
  digitar.addEventListener("click", function () {
    abrirTempo(tarefa);
  });

  area.append(visor, botao, digitar, zerar);
  return area;
}

// ===== DIGITAR O TEMPO =====
let tarefaDoTempo = null; // de qual tarefa é a janela aberta

function abrirTempo(tarefa) {
  tarefaDoTempo = tarefa;
  const s = segundos(tarefa, diaEscolhido); // já vem com o tempo atual
  el("horas").value = Math.floor(s / 3600);
  el("minutos").value = Math.floor(s / 60) % 60;
  el("janela-tempo").showModal();
}

el("form-tempo").addEventListener("submit", function () {
  const tarefa = tarefaDoTempo;
  // Se o cronômetro deste dia estava correndo, ele para
  if (tarefa.rodando && tarefa.rodando.data === chaveDe(tarefa, diaEscolhido)) delete tarefa.rodando;
  const minutos = Number(el("horas").value) * 60 + Number(el("minutos").value);
  tarefa.tempos = tarefa.tempos || {};
  tarefa.tempos[chaveDe(tarefa, diaEscolhido)] = minutos * 60; // guardamos em segundos
  salvarAcao(tarefa);
});

// Mostra a meta convertida enquanto você digita
function mostrarMetaEmHoras() {
  const min = Number(el("meta").value);
  el("meta-em-horas").textContent = min >= 60 ? "= " + textoMinutos(min) : "";
}
el("meta").addEventListener("input", mostrarMetaEmHoras);

// A cada 1000 milissegundos, atualiza só os visores que estão correndo
setInterval(function () {
  document.querySelectorAll(".rodando").forEach(function (visor) {
    const tarefa = tarefas.find(function (t) { return String(t.id) === visor.dataset.id; });
    if (!tarefa) return;
    if (tarefa.tipo === "max-tempo" && passouLimite(tarefa, diaEscolhido) && !visor.textContent.includes("passou")) {
      salvarAcao(tarefa); // estourou o limite: vira falha na hora
      return;
    }
    if (metaAtingida(tarefa, diaEscolhido) && !visor.textContent.includes("meta batida")) {
      salvarAcao(tarefa); // bateu a meta agora: redesenha já como concluída
      return;
    }
    visor.textContent = textoTempo(tarefa, diaEscolhido);
  });
}, 1000);

// Fecha qualquer menu aberto
function fecharMenus() {
  document.querySelectorAll(".menu").forEach(function (m) { m.hidden = true; });
}
document.addEventListener("click", fecharMenus); // tocar em qualquer lugar fecha

function desenharTela() {
  atualizarUnicas();
  desenharCalendario();
  desenharTarefas();
  atualizarResumo();
  desenharNumeros();
  desenharTodas();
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

// Abre o formulário: vazio para criar, ou preenchido para editar
function abrirFormulario(tarefa) {
  el("formulario").reset(); // limpa o que havia antes
  preencherCategorias();
  el("periodo").innerHTML = "";
  periodos.forEach(function (p) { el("periodo").append(new Option(p.nome, p.id)); });
  editando = tarefa ? tarefa.id : null;
  el("data").value = tarefa ? tarefa.data : diaEscolhido;
  el("data-fim").value = (tarefa && tarefa.dataFim) || "";
  el("data-fim").min = el("data").value; // término não pode ser antes do início
  if (tarefa) {
    el("texto").value = tarefa.titulo;
    el("categoria").value = tarefa.categoria;
    el("tipo").value = tarefa.tipo || "simples";
    el("vezes").value = tarefa.vezes || 3;
    el("itens").value = (tarefa.itens || []).join("\n");
    el("nota").value = (tarefa.notas || {})[diaDaNota(tarefa)] || "";
    el("cronometro").checked = Boolean(tarefa.cronometro);
    el("meta").value = tarefa.meta || "";
    el("limite").value = tarefa.limite || 0;
    el("periodo").value = tarefa.periodo;
    el("prioridade").value = tarefa.prioridade || "";
    el("hora").value = tarefa.hora || "";
    el("fim").value = tarefa.fim || "";
    el("repetir").value = tarefa.repetir || "nunca";
    el("intervalo").value = tarefa.intervalo || 3;
    if (tarefa.repetir === "semanal") { // marca os dias que já estavam marcados
      document.querySelectorAll("[name=dia]").forEach(function (caixa) {
        caixa.checked = tarefa.dias.includes(Number(caixa.value));
      });
    }
  }
  el("titulo-form").textContent = tarefa ? "Editar tarefa" : "Nova tarefa";
  el("salvar").textContent = tarefa ? "Salvar alterações" : "Salvar";
  mostrarPasso(1);
  mostrarCampos();
  el("janela").showModal(); // abre a janela
}

// ===== ESTATÍSTICAS DOS HÁBITOS (tarefas que se repetem) =====
let habitoAtual = null;          // id do hábito mostrado
let mesEstatistica = new Date();

// Como foi uma data marcada do hábito
function situacaoDoDia(t, data) {
  if (foiPulada(t, data)) return "pulado";
  if (falhou(t, data)) return "nao";
  if (estaFeita(t, data)) return "feito";
  if (data === ocorrencia(t, paraTexto(new Date()))) return "pendente"; // ainda dá tempo
  const registro = (t.feitas || {})[data];
  const parte = typeof registro === "number" ? registro : (registro || []).length;
  return parte > 0 ? "parcial" : "nao";
}

// Todas as datas marcadas, do início até hoje
function historico(t) {
  const hojeTexto = paraTexto(new Date());
  const lista = [];
  const d = new Date(t.data + "T00:00");
  while (paraTexto(d) <= hojeTexto) {
    const data = paraTexto(d);
    if (programada(t, data)) {
      const situacao = situacaoDoDia(t, data);
      const registro = (t.feitas || {})[data];
      let vezes = situacao === "feito" ? 1 : 0;
      if (t.tipo === "vezes") vezes = typeof registro === "number" ? registro : (situacao === "feito" ? t.vezes : 0);
      const quando = situacao === "feito" ? (t.resolvidas || {})[data] || data : data; // dia em que foi feito
      lista.push({ data: data, situacao: situacao, quando: quando, vezes: vezes });
    }
    d.setDate(d.getDate() + 1);
  }
  return lista;
}

// Pulado e pendente não somam nem quebram a sequência
function sequencias(lista) {
  let atual = 0;
  let maior = 0;
  lista.forEach(function (x) {
    if (x.situacao === "feito") atual++;
    else if (x.situacao === "nao" || x.situacao === "parcial") atual = 0;
    maior = Math.max(maior, atual);
  });
  return { atual: atual, maior: maior };
}

// Quantas vezes nos últimos "dias" (0 = desde o começo)
function vezesDesde(lista, dias) {
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - dias + 1);
  const corte = dias ? paraTexto(inicio) : "";
  return lista.reduce(function (soma, x) { return soma + (x.quando >= corte ? x.vezes : 0); }, 0);
}

function desenharEstatisticas() {
  const habitos = tarefas.filter(function (t) { return textoRepeticao(t); });
  el("sem-habito").hidden = habitos.length > 0;
  el("habito").hidden = el("conteudo-estatisticas").hidden = habitos.length === 0;
  if (!habitos.length) return;

  const t = habitos.find(function (x) { return x.id === habitoAtual; }) || habitos[0];
  habitoAtual = t.id;
  el("habito").innerHTML = "";
  habitos.forEach(function (x) { el("habito").append(new Option(x.titulo, x.id)); });
  el("habito").value = t.id;

  const lista = historico(t);
  const seq = sequencias(lista);
  el("numeros-habito").innerHTML = "";
  [["Sequência atual", seq.atual], ["Maior sequência", seq.maior], ["Últimos 7 dias", vezesDesde(lista, 7)],
   ["Últimos 30 dias", vezesDesde(lista, 30)], ["Últimos 365 dias", vezesDesde(lista, 365)], ["Total", vezesDesde(lista, 0)]
  ].forEach(function (par) {
    const caixa = document.createElement("div");
    const numero = document.createElement("b");
    const nome = document.createElement("span");
    numero.textContent = par[1];
    nome.textContent = par[0];
    caixa.append(numero, nome);
    el("numeros-habito").append(caixa);
  });

  // Monta a marcação de cada dia
  const dias = {};
  lista.forEach(function (x) {
    const nomes = { feito: "Feito", pulado: "Pulado", nao: "Não feito", parcial: "Parcial", pendente: "Ainda pendente" };
    let texto = nomes[x.situacao];
    const motivo = ((x.situacao === "pulado" ? t.puladas : t.falhas) || {})[x.data];
    if (motivo && (x.situacao === "pulado" || x.situacao === "nao")) texto += ". Motivo: " + motivo;
    if (x.quando !== x.data) { // feito com atraso: marca os dois dias
      dias[x.data] = { classe: "depois", texto: "Feito depois, em " + diaMes(x.quando), vezes: 0 };
      dias[x.quando] = { classe: "feito", texto: "Feito o de " + diaMes(x.data), vezes: x.vezes };
    } else {
      dias[x.data] = { classe: x.situacao, texto: texto, vezes: x.vezes };
    }
  });

  // Calendário do mês
  const ano = mesEstatistica.getFullYear();
  const mes = mesEstatistica.getMonth();
  el("est-mes").textContent = mesEstatistica.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  el("est-calendario").innerHTML = "";
  for (let i = 0; i < (new Date(ano, mes, 1).getDay() + 6) % 7; i++) {
    el("est-calendario").append(document.createElement("i"));
  }
  for (let n = 1; n <= new Date(ano, mes + 1, 0).getDate(); n++) {
    const data = paraTexto(new Date(ano, mes, n));
    const info = dias[data];
    const botao = document.createElement("button");
    botao.textContent = n;
    if (info) botao.className = "s-" + info.classe;
    if (info && t.tipo === "vezes" && info.vezes) {
      const conta = document.createElement("em");
      conta.textContent = info.vezes + "x";
      botao.append(conta);
    }
    botao.addEventListener("click", function () {
      el("est-detalhe").textContent = diaMes(data) + ": " +
        (info ? info.texto + (info.vezes > 1 ? " (" + info.vezes + " vezes)" : "") : "sem registro");
    });
    el("est-calendario").append(botao);
  }
}

function abrirEstatisticas(id) {
  habitoAtual = id;
  mesEstatistica = new Date();
  mesEstatistica.setDate(1);
  el("est-detalhe").textContent = "Toque em um dia para ver os detalhes.";
  desenharEstatisticas();
  el("janela-estatisticas").showModal();
}

el("abrir-estatisticas").addEventListener("click", function () { abrirEstatisticas(habitoAtual); });
el("habito").addEventListener("change", function () {
  habitoAtual = Number(el("habito").value);
  desenharEstatisticas();
});
el("est-anterior").addEventListener("click", function () {
  mesEstatistica.setMonth(mesEstatistica.getMonth() - 1, 1);
  desenharEstatisticas();
});
el("est-proximo").addEventListener("click", function () {
  mesEstatistica.setMonth(mesEstatistica.getMonth() + 1, 1);
  desenharEstatisticas();
});

// ===== FORMULÁRIO EM PASSOS =====
let passoAtual = 1;

function mostrarPasso(n) {
  passoAtual = n;
  document.querySelectorAll(".passo").forEach(function (d) { d.hidden = d.dataset.passo !== String(n); });
  document.querySelectorAll("[data-ir]").forEach(function (b) { b.classList.toggle("ativa", b.dataset.ir === String(n)); });
  el("voltar").hidden = n === 1;
  el("avancar").hidden = n === 3;
  el("salvar").hidden = n !== 3;
  el("salvar-agora").hidden = n === 3;
}

// Confere os campos de um passo; se faltar algo, mostra onde
function passoValido(n) {
  const campos = document.querySelectorAll('[data-passo="' + n + '"] input, [data-passo="' + n + '"] textarea');
  for (const campo of campos) {
    if (!campo.checkValidity()) {
      mostrarPasso(n);
      campo.reportValidity(); // o balãozinho "preencha este campo"
      return false;
    }
  }
  return true;
}

// Para avançar, o passo atual precisa estar certo
function irPara(n) {
  if (n > passoAtual && !passoValido(passoAtual)) return;
  mostrarPasso(n);
}

el("avancar").addEventListener("click", function () { irPara(passoAtual + 1); });
el("voltar").addEventListener("click", function () { irPara(passoAtual - 1); });
document.querySelectorAll("[data-ir]").forEach(function (b) {
  b.addEventListener("click", function () { irPara(Number(b.dataset.ir)); });
});
// Enter avança para o próximo passo em vez de salvar
el("formulario").addEventListener("keydown", function (evento) {
  if (evento.key === "Enter" && evento.target.tagName === "INPUT" && passoAtual < 3) {
    evento.preventDefault();
    irPara(passoAtual + 1);
  }
});

el("nova").addEventListener("click", function () {
  abrirFormulario(null);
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

  const formato = el("tipo").value; // tipo da tarefa
  el("campo-vezes").hidden = formato !== "vezes";
  el("vezes").disabled = formato !== "vezes";
  el("campo-itens").hidden = formato !== "lista";
  el("itens").required = formato === "lista"; // lista precisa de pelo menos um item

  el("campo-meta").hidden = !el("cronometro").checked;
  el("meta").disabled = !el("cronometro").checked;
  const evitar = formato === "max-vezes" || formato === "max-tempo";
  el("campo-limite").hidden = !evitar;
  el("limite").disabled = !evitar;
  el("rotulo-limite").textContent = formato === "max-tempo" ? "No máximo quantos minutos por dia?" : "No máximo quantas vezes por dia?";
  el("campo-cronometro").hidden = evitar;
  if (evitar) el("campo-meta").hidden = true;
  mostrarMetaEmHoras();
}
el("cronometro").addEventListener("change", mostrarCampos);
el("tipo").addEventListener("change", mostrarCampos);
el("repetir").addEventListener("change", mostrarCampos);

// "submit" acontece ao tocar em Salvar
el("data").addEventListener("change", function () {
  el("data-fim").min = el("data").value;
});

el("formulario").addEventListener("submit", function (evento) {
  if (![1, 2, 3].every(passoValido)) { // confere os três passos
    evento.preventDefault();
    return;
  }
  const data = el("data").value;

  // Junta os dias marcados; se nenhum, usa o dia da semana da data
  const dias = [];
  document.querySelectorAll("[name=dia]:checked").forEach(function (caixa) {
    dias.push(Number(caixa.value));
  });
  if (dias.length === 0) dias.push(new Date(data + "T00:00").getDay());

  // Cada linha digitada vira um item (linhas vazias são ignoradas)
  const itens = el("itens").value.split("\n").map(function (i) { return i.trim(); }).filter(Boolean);
  const tipo = el("tipo").value === "lista" && itens.length === 0 ? "simples" : el("tipo").value;

  const nova = {
    cronometro: tipo === "max-tempo" || (tipo !== "max-vezes" && el("cronometro").checked),
    meta: tipo.startsWith("max") ? 0 : Number(el("meta").value) || 0, // 0 = sem meta
    limite: Math.max(0, Number(el("limite").value) || 0),
    tipo: tipo,
    vezes: Math.max(2, Number(el("vezes").value) || 2),
    itens: itens,
    id: editando !== null ? editando : Date.now(), // ao editar, mantém o mesmo número
    titulo: el("texto").value,
    categoria: el("categoria").value,
    periodo: el("periodo").value,
    prioridade: el("prioridade").value,
    hora: el("hora").value,
    fim: el("fim").value,
    data: data,
    dataFim: el("data-fim").value,
    repetir: el("repetir").value,
    dias: dias,
    intervalo: Math.max(1, Number(el("intervalo").value) || 1) // nunca menor que 1
  };
  if (!aconteceEm(nova, diaDaNota(nova))) { // nenhum dia no intervalo
    evento.preventDefault(); // mantém o formulário aberto
    mostrarPasso(2);
    abrirAviso({ titulo: "Nenhum dia cai nesse intervalo", texto: "Confira os dias escolhidos e a data de término." });
    return;
  }

  if (editando !== null) {
    // Troca só a tarefa com este id; as outras continuam iguais
    tarefas = tarefas.map(function (t) {
      return t.id === editando ? Object.assign({}, t, nova) : t;
    });
  } else {
    tarefas.push(nova);
  }
  salvar();

  // Se a tarefa não cai no dia que está na tela, vai para o primeiro dia dela
  const salva = tarefas.find(function (t) { return t.id === nova.id; });
  diaEscolhido = diaDaNota(salva);
  mesVisivel = new Date(diaEscolhido + "T00:00");
  mesVisivel.setDate(1);

  // A nota vale só para o dia que fica na tela
  const nota = el("nota").value.trim();
  salva.notas = salva.notas || {};
  if (nota) salva.notas[diaEscolhido] = nota;
  else delete salva.notas[diaEscolhido];
  salvar();
  desenharTela();
  // Rola a tela até a tarefa salva, para ela aparecer inteira
  setTimeout(function () {
    const linha = document.querySelector('section li[data-id="' + salva.id + '"]');
    if (linha) linha.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 100);
});

// Coloca as categorias na lista suspensa do formulário
function preencherCategorias() {
  el("categoria").innerHTML = "";
  categorias.forEach(function (nome) {
    el("categoria").append(new Option(nome));
  });
  el("categoria").append(new Option("Sem categoria", ""));
}

function desenharCategorias() {
  el("lista-categorias").innerHTML = "";
  categorias.forEach(function (nome) {
    const item = document.createElement("li");
    item.append(nome, menuDeOpcoes("Opções de " + nome, function () {
      renomearCategoria(nome);
    }, function () {
      excluirCategoria(nome);
    }));
    el("lista-categorias").append(item);
  });
}

function renomearCategoria(antigo) {
  abrirAviso({ titulo: "Renomear categoria", campo: antigo, botao: "Salvar", aoConfirmar: function (novo) {
  if (!novo || novo === antigo) return; // cancelou ou não mudou nada
  const repetida = categorias.some(function (c) {
    return c !== antigo && c.toLowerCase() === novo.toLowerCase();
  });
  if (repetida) {
    abrirAviso({ titulo: "Já existe uma categoria com esse nome." });
    return;
  }
  categorias = categorias.map(function (c) { return c === antigo ? novo : c; });
  trocarCategoria(antigo, novo);
  } });
}

function excluirCategoria(nome) {
  abrirAviso({ titulo: "Excluir " + nome + "?", texto: "As tarefas dela ficam sem categoria.", botao: "Excluir", perigo: true,
    aoConfirmar: function () {
      categorias = categorias.filter(function (c) { return c !== nome; });
      trocarCategoria(nome, ""); // "" significa sem categoria
    } });
}

// Atualiza as tarefas que usavam a categoria, salva e redesenha
function trocarCategoria(antiga, nova) {
  tarefas.forEach(function (t) {
    if (t.categoria === antiga) t.categoria = nova;
  });
  salvarCategorias();
  salvar();
  desenharCategorias();
  desenharTela();
}

el("form-categoria").addEventListener("submit", function (evento) {
  evento.preventDefault(); // impede a página de recarregar
  const nome = el("nova-categoria").value.trim();
  const repetida = categorias.some(function (c) { return c.toLowerCase() === nome.toLowerCase(); });
  if (nome && !repetida) {
    categorias.push(nome);
    salvarCategorias();
  }
  el("form-categoria").reset();
  desenharCategorias();
});

// ===== TELA COM TODAS AS TAREFAS =====
// A tarefa foi concluída nesta data?
function estaFeita(tarefa, data) {
  if (negativa(tarefa)) return cumprida(tarefa, data);
  if (metaAtingida(tarefa, data)) return true;
  const registro = (tarefa.feitas || {})[chaveDe(tarefa, data)];
  if (tarefa.tipo === "lista") {
    return Array.isArray(registro) && tarefa.itens.every(function (i) { return registro.includes(i); });
  }
  return registro >= (tarefa.tipo === "vezes" ? tarefa.vezes : 1);
}

function desenharTodas() {
  el("lista-recorrentes").innerHTML = "";
  el("lista-unicas").innerHTML = "";
  const porData = tarefas.slice().sort(function (a, b) { return a.data.localeCompare(b.data); });

  porData.forEach(function (tarefa) {
    const repeticao = textoRepeticao(tarefa);
    const item = document.createElement("li");
    const texto = document.createElement("div");
    const detalhe = document.createElement("small");
    const data = tarefa.data.split("-").reverse().join("/"); // 2026-12-26 vira 26/12/2026

    let situacao;
    if (repeticao) { // recorrente: conta os dias em que foi concluída
      const datas = Object.keys(Object.assign({}, tarefa.feitas, tarefa.tempos));
      if (tarefa.rodando && !datas.includes(tarefa.rodando.data)) datas.push(tarefa.rodando.data);
      const dias = datas.filter(function (d) { return estaFeita(tarefa, d); });
      situacao = " · feita em " + dias.length + " dia(s)";
    } else {
      situacao = foiPulada(tarefa, tarefa.data) || falhou(tarefa, tarefa.data) ? "" : tarefa.concluidaEm ? " · Feita em " + diaMes(tarefa.concluidaEm) : " · pendente";
    }

    detalhe.textContent = textoPrioridade(tarefa) + (tarefa.categoria || "Sem categoria") + " · " + nomeDoPeriodo(tarefa.periodo) + (textoHorario(tarefa) ? " · " + textoHorario(tarefa) : "") + " · " +
      (repeticao ? "desde " : "") + data + repeticao + situacao;
    if (tarefa.cronometro) { // soma o tempo de todos os dias
      detalhe.textContent += " · total " + formatar(tempoTotal(tarefa));
    }
    const quantas = Object.keys(tarefa.notas || {}).length;
    if (quantas) detalhe.textContent += " · " + quantas + " nota(s)";
    texto.className = "texto";
    texto.append(tarefa.titulo, detalhe);
    if (negativa(tarefa)) detalhe.textContent += " · a evitar";
    const falhas = Object.keys(tarefa.falhas || {}).length;
    if (falhas) detalhe.textContent += " · " + falhas + " falha(s)";
    const puladas = Object.keys(tarefa.puladas || {}).length;
    if (puladas) detalhe.textContent += " · pulada " + puladas + "x";
    if (tarefa.dataFim) detalhe.textContent += " · até " + diaMes(tarefa.dataFim);
    emEtiquetas(detalhe);
    item.append(texto, criarMenu(tarefa));
    el(repeticao ? "lista-recorrentes" : "lista-unicas").append(item);
  });
}

// Devolve as categorias padrão que foram apagadas, sem mexer nas outras
el("restaurar-categorias").addEventListener("click", function () {
  const faltando = CATEGORIAS_PADRAO.filter(function (padrao) {
    return !categorias.some(function (c) { return c.toLowerCase() === padrao.toLowerCase(); });
  });
  if (faltando.length === 0) {
    abrirAviso({ titulo: "Nada para restaurar", texto: "Todas as categorias padrão já estão na lista." });
    return;
  }
  categorias = categorias.concat(faltando);
  salvarCategorias();
  desenharCategorias();
});

el("abrir-todas").addEventListener("click", function () {
  desenharTodas();
  el("janela-todas").showModal();
});

el("abrir-categorias").addEventListener("click", function () {
  desenharCategorias();
  el("janela-categorias").showModal();
});

// Todo botão "Fechar" fecha a janela onde ele está
document.querySelectorAll("[data-fechar]").forEach(function (botao) {
  botao.addEventListener("click", function () { botao.closest("dialog").close(); });
});

// Ao escolher o horário, o período é ajustado sozinho
el("hora").addEventListener("change", function () {
  if (!el("hora").value) return;
  const h = Number(el("hora").value.split(":")[0]); // "14:30" vira 14
  const sugerido = h >= 5 && h < 12 ? "manha" : h >= 12 && h < 18 ? "tarde" : "noite";
  if (periodos.some(function (p) { return p.id === sugerido; })) el("periodo").value = sugerido;
});

// Ao voltar para o app, redesenha; se virou o dia, vai para o dia novo
let ultimoDia = paraTexto(new Date());
document.addEventListener("visibilitychange", function () {
  if (document.hidden) return;
  const agora = paraTexto(new Date());
  if (agora !== ultimoDia) {
    ultimoDia = agora;
    diaEscolhido = agora;
    mesVisivel = new Date(agora + "T00:00");
    mesVisivel.setDate(1);
  }
  desenharTela();
});

desenharTela(); // desenha tudo quando o app abre

// Se aparecer no rodapé, o app.js novo está funcionando
el("versao").textContent = "versão 31";
