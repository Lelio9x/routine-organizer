# Routine Organizer

Aplicação web (PWA) para organização de rotina diária, semanal e mensal, com caixa de entrada de tarefas, notificações em tempo real, autenticação por código de 6 dígitos via e-mail e motor de agendamento baseado em **Árvore Binária de Busca Auto-Balanceada (AVL)**.

> **Origem e inspiração:** Este projeto nasceu de um pedido especial da minha namorada, **Maria Fernanda**, que queria um organizador de rotina feito sob medida para acompanhar o dia a dia dela. A interface e o fluxo de uso deste projeto foram inspirados diretamente no aplicativo **Structured** (Daily Planner), reproduzindo sua proposta visual de linha do tempo vertical com intervalos de tempo livre, ícones coloridos por tarefa e caixa de entrada (Inbox) para fins de estudo e implementação prática de Estruturas de Dados. Projeto desenvolvido como exercício prático de aprendizado, com suporte do Gemini na revisão de código, estruturação da arquitetura, deploy e consolidação dos conceitos aplicados.

## Funcionalidades

* **Linha do tempo multi-visão:** visualização por **Dia**, **Semana** e **Mês**, com cálculo automático de intervalos de tempo livre entre tarefas.

* **Duração em horas e minutos:** criação e edição de tarefas com campos separados de horas e minutos, convertidos internamente para minutos totais.

* **Caixa de Entrada (Inbox):** captura rápida de ideias e tarefas sem horário definido, que podem ser agendadas na linha do tempo posteriormente.

* **Prevenção de conflitos:** bloqueio automático de sobreposição de horários (`409 Conflict`) com indicação da tarefa conflitante.

* **Notificações e PWA:** alertas no navegador para compromissos do dia e suporte a instalação como aplicativo (Manifest + Service Worker).

* **Autenticação segura:** hash de senhas com PBKDF2, verificação de conta com código OTP de 6 dígitos enviado por e-mail (Brevo) e fluxo completo de **Esqueci minha senha**.

* **Tema claro e escuro:** alternância de tema persistida no navegador.

## Estrutura de Dados: Árvore Binária de Busca (AVL)

O núcleo lógico da agenda no backend utiliza uma **Árvore Binária de Busca Auto-Balanceada (AVL)** implementada em `backend/app/routine/binary_tree.py` e integrada ao serviço de rotina em `backend/app/routine/service.py`.

### Por que AVL em vez de uma ABB comum?

Em um organizador de rotina, é muito comum que o usuário cadastre tarefas em ordem cronológica crescente (por exemplo: `08:00`, `09:00`, `10:00`). Em uma Árvore Binária de Busca simples, inserções ordenadas fazem a árvore degenerar em uma lista encadeada, degradando a busca para $O(n)$.

A implementação AVL calcula o fator de balanceamento a cada inserção e remoção e aplica automaticamente as quatro rotações clássicas (simples à direita, simples à esquerda, dupla esquerda-direita e dupla direita-esquerda), mantendo a altura controlada em $O(\log n)$.

### Indexação por chave temporal (`time_key`)

* **Visão diária (`/routine/day`):** cada nó é indexado pelo minuto de início da tarefa (`0` a `1439`).

* **Visões de semana e mês (`/routine/range`):** para ordenar múltiplos dias na mesma árvore sem colisão entre tarefas que começam no mesmo horário em datas diferentes, o sistema gera uma chave inteira composta:

  ```
  chave = AAAAMMDD * 10000 + start_minutes
  ```

  Como um dia possui no máximo 4 dígitos de minutos (`1439`), multiplicar a data por `10000` reserva os quatro últimos dígitos exclusivamente para o horário.

### Operações da árvore no sistema

| Operação | Onde é utilizada | Papel na aplicação | Complexidade |
| ----- | ----- | ----- | ----- |
| `insert(key, task)` | `_build_day_tree`, `get_range_routine` | Popula a árvore com as tarefas agendadas mantendo o balanceamento AVL | $O(\log n)$ |
| `in_order()` | `get_day_routine`, `get_free_time`, `get_range_routine` | Percurso em-ordem iterativo (com pilha explícita) que ordena a agenda sem depender de `ORDER BY` no SQL | $O(n)$ |
| `search(time_key)` | `search_task_by_time`, `find_conflict` | Localiza uma tarefa pelo minuto exato de início na rota `/routine/search` | $O(\log n)$ |
| `predecessor` / `successor` | `find_conflict` (`scheduling.py`) | Consulta apenas os vizinhos imediatamente anterior e posterior ao horário desejado para detectar sobreposições | $O(\log n)$ |
| `remove(time_key)` | `update_task` | Remove temporariamente a versão antiga da tarefa ao editar horário/duração no mesmo dia, evitando falso conflito consigo mesma | $O(\log n)$ |

### Arquitetura *stateless* e Caixa de Entrada

* **Persistência vs. Domínio:** o banco de dados (PostgreSQL em produção / SQLite localmente) garante a persistência dos dados, enquanto a AVL é reconstruída por requisição para manter a API FastAPI *stateless* e isolada por usuário.

* **Inbox:** tarefas da Caixa de Entrada não possuem data nem horário definidos, portanto permanecem fora da árvore até o momento em que são agendadas (`schedule_inbox_task`), quando passam pela validação de conflitos da AVL.

## Tecnologias Utilizadas

* **Backend:** Python, FastAPI, SQLAlchemy, Pydantic, Uvicorn

* **Banco de Dados:** PostgreSQL (Neon em produção) e SQLite (desenvolvimento local)

* **Frontend:** HTML5, CSS3, JavaScript (Vanilla), Bootstrap 5, Bootstrap Icons, PWA (Service Worker & Manifest)

* **E-mail transacional:** Brevo API

* **Testes:** Pytest

## Estrutura do Projeto

```
routine-organizer/
├── backend/
│   ├── app/
│   │   ├── core/          # Configurações, banco, segurança (PBKDF2/JWT), e-mail e seed
│   │   ├── routine/       # Árvore AVL (binary_tree.py), agendamento, rotas, schemas e serviço
│   │   ├── users/         # Cadastro, login, verificação OTP e redefinição de senha
│   │   └── ...            # Módulos adicionais da aplicação
│   ├── tests/             # Testes automatizados (test_scheduling.py)
│   ├── main.py            # Ponto de entrada da API FastAPI
│   └── requirements.txt
└── frontend/
    ├── css/               # Estilos (tema claro/escuro e layout responsivo)
    ├── icons/             # Ícones do PWA (192x192 e 512x512)
    ├── js/                # API, autenticação, rotina, notificações e tema
    ├── index.html
    ├── manifest.json
    └── sw.js              # Service Worker
```

## Como Executar Localmente

### 1. Clonar o repositório

```bash
git clone https://github.com/Lelio9x/routine-organizer.git
cd routine-organizer
```

### 2. Configurar e rodar o Backend

```bash
cd backend
python -m venv venv
```

Ative o ambiente virtual:

* **Windows (PowerShell):** `.\venv\Scripts\Activate.ps1`

* **Linux/macOS:** `source venv/bin/activate`

Instale as dependências e configure o arquivo `.env` a partir do `.env.example`:

```bash
pip install -r requirements.txt
cp .env.example .env
```

Inicie o servidor FastAPI:

```bash
uvicorn main:app --reload
```

A API ficará disponível em `http://127.0.0.1:8000` (documentação interativa em `/docs`).

### 3. Executar o Frontend

Abra `frontend/index.html` com um servidor estático local (por exemplo, a extensão **Live Server** do VS Code ou `python -m http.server 5500` dentro da pasta `frontend/`).

### 4. Rodar os testes automatizados

Na pasta `backend/`:

```bash
pytest
```
