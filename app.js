//Guarda os sete botões e o título do dia
const botoes=document.querySelectorAll(".dias button");
const titulo=document.querySelector("#titulo-dia");

//O que fazer quando um dia é escolhido
function escolherDia(botao){
    botoes.forEach(function(outro){
        outro.classList.remove("Selecionado");
    });
    botao.classList.add("Selecionado");
    titulo.textContent=botao.dataset.nome;
}

//Cada botão passa a "escutar" o toque
botoes.forEach(function(botao){
    botao.addEventListener("click",function(){
        escolherDia(botao);
    });
});

//Ao abrir, escolhe o dia de hoje
const hoje=new Date().getDay();//0=domingo, 1=segunda...
escolherDia(botoes[(hoje+6)%7]);