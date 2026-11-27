# 🏎️ Asfalto Zero

<div align="center">

![Status](https://img.shields.io/badge/Status-Conclu%C3%ADdo-green)
![Versão](https://img.shields.io/badge/Vers%C3%A3o-1.0.0-blue)
![Three.js](https://img.shields.io/badge/Three.js-0.169.0-black)
![WebGL](https://img.shields.io/badge/WebGL-3D-orange)
![Node](https://img.shields.io/badge/Node-18%2B-brightgreen)

</div>

## 📋 Sobre o Projeto

Jogo de corrida arcade 3D desenvolvido com **HTML, CSS, JavaScript, Three.js e WebGL**. O jogador disputa um circuito fechado contra cinco pilotos de IA em provas de três voltas, com física arcade que combina derrapagem, nitro e colisões. Toda a parte visual é gerada em tempo real (pista, cenário, carros e efeitos) e o áudio é 100% sintetizado no navegador, incluindo motor, pneus, vento e uma trilha em estilo MIDI que pode ser baixada como arquivo `.mid` real.

### ✨ Principais Funcionalidades

- 🏁 **Corrida Completa**
  - **Circuito fechado**: pista gerada por spline Catmull-Rom, com zebras, barreiras, arquibancadas, semáforo e grid de largada.
  - **Seis carros e três voltas**: jogador mais cinco IA, contagem regressiva, controle de voltas, posições em tempo real, volta mais rápida e bandeirada.
  - **Resultados**: classificação final com tempos, gaps, melhor volta e opções de correr de novo ou voltar ao menu.

- 🤖 **Demonstração Automática no Menu**
  - O computador corre sozinho no fundo do menu, encadeando partidas com as seis IA.
  - Ao clicar em **INICIAR CORRIDA**, a demo é encerrada e a prova real começa com as três voltas.

- 🧠 **Inteligência Artificial**
  - Pilotos com habilidades, linha de corrida e sementes diferentes, capazes de ultrapassar, frear nas curvas e usar nitro.
  - Física compartilhada entre jogador e IA, garantindo disputas justas.

- 🎥 **Câmeras Dinâmicas**
  - Perseguição com compensação de velocidade, capô e órbita no menu/resultados.
  - Tremor de câmera em impactos e efeitos de velocidade em alta.

- 🎛️ **HUD Completo**
  - Velocímetro SVG, marcha, barra de nitro, tempos por volta, posições com gaps, minimapa, contagem e mensagens de corrida.
  - Pausa pelo botão do HUD, por `Esc`/`P` e automaticamente ao trocar de aba.

- 🔊 **Áudio e Trilha MIDI**
  - Motor, derrapagem, vento, nitro, colisões, contagem e voltas gerados via Web Audio API.
  - Trilha original em Lá menor (126 BPM) com exportação para MIDI SMF tipo 0.

- 🚗 **Personalização e Acessibilidade**
  - Três carros com estatísticas e pinturas distintas, além de toggles de trilha, efeitos e gráficos.
  - Suporte a teclado, gamepad e controles de toque em telas pequenas.

## 🛠️ Tecnologias Utilizadas

**Front-end:**
- ![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/css3-%231572B6.svg?style=for-the-badge&logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E)
- Interface em DOM/SVG/Canvas, sem frameworks de UI.

**Engine 3D e Áudio:**
- ![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white) (WebGL, materiais PBR, sombras e pós-processamento leve)
- ![Web Audio](https://img.shields.io/badge/Web%20Audio%20API-FF6B2C?style=for-the-badge&logo=webaudio&logoColor=white) (síntese procedural e sequenciador)

**Build e Ferramentas:**
- ![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white)
- ![esbuild](https://img.shields.io/badge/esbuild-FFCF00?style=for-the-badge&logo=esbuild&logoColor=black) (bundle IIFE minificado)

## 🚀 Configuração e Instalação

1. **Clone o Repositório**
```bash
git clone git@github.com:correaito/asfaltzero.git
cd asfaltzero
```

2. **Instale as Dependências**
```bash
npm install
```

3. **Execute o Projeto**
```bash
npm start      # build + servidor em http://localhost:5173
```
Para desenvolvimento com rebuild automático:
```bash
npm run dev    # esbuild em modo watch
```

> O bundle compilado (`dist/game.js`) já está versionado, portanto também é possível abrir o `index.html` diretamente no navegador, inclusive via `file://`.

## 🎮 Controles

| Ação | Teclas |
| --- | --- |
| Acelerar | `W` / `↑` |
| Frear / ré | `S` / `↓` |
| Virar | `A` `D` / `←` `→` |
| Freio de mão (derrapagem) | `Espaço` |
| Nitro | `Shift` |
| Trocar câmera (perseguição / capô) | `C` |
| Voltar à pista | `R` |
| Pausar | `Esc` / `P` |
| Música | `M` |
| Iniciar / correr de novo | `Enter` |

## 📁 Estrutura do Projeto

```
asfaltzero/
├── assets/           # Trilha exportada em .mid
├── dist/             # Bundle compilado (game.js)
├── src/
│   ├── audio/        # Sintetizador, sequenciador e exportação MIDI
│   ├── entities/     # Modelo do carro, física, IA e frota
│   ├── systems/      # Input, câmera, efeitos, colisões, demo e corrida
│   ├── ui/           # HUD (SVG/Canvas) e telas
│   └── world/        # Pista, cenário e texturas geradas
├── styles/           # Layout e identidade visual
├── tools/            # Servidor estático de desenvolvimento
├── index.html        # DOM do menu, HUD e telas
└── package.json
```

## 🎵 Áudio e MIDI

Toda a parte sonora é procedural (WebAudio): nada de arquivos de áudio externos. A trilha é gerada por um sequenciador interno em Lá menor, 126 BPM, e pode ser baixada como arquivo MIDI padrão (SMF tipo 0) pelo menu ou pela tela de pausa — o mesmo arquivo está versionado em `assets/asfalto-zero.mid`.

## 🤝 Contribuição

1. Faça um Fork do projeto
2. Crie uma Branch para sua Feature (`git checkout -b feature/NovaFeature`)
3. Commit suas mudanças (`git commit -m 'Add: Nova pista ou modo de jogo'`)
4. Push para a Branch (`git push origin feature/NovaFeature`)
5. Abra um Pull Request informando o escopo e as mudanças

## 📄 Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

---

<div align="center">
Desenvolvido com ❤️ por <b>Alan Garmatter</b>
</div>
