# **App Name**: Mesa Direta

## Core Features:

- Gerenciamento de Pedidos (Garçom): Permite ao garçom abrir mesas, adicionar/remover itens do cardápio com observações e quantidades, e enviar pedidos à cozinha e caixa em tempo real.
- Visualização de Status e Solicitação de Conta (Garçom): Garçom pode visualizar o status dos pedidos, o total da conta atualizado, solicitar a conta e encerrar o atendimento da mesa após o pagamento.
- Painel de Cozinha em Tempo Real: Exibe automaticamente novos pedidos com detalhes como número da mesa, garçom, horário e observações, e permite atualizar o status dos itens (Novo, Em preparo, Pronto, Entregue).
- Controle Financeiro de Caixa: O caixa visualiza mesas abertas e consumo em tempo real, com atualização automática do valor total, e pode fechar a mesa.
- Gestão de Cardápio: Permite cadastrar e gerenciar categorias, produtos com preço, descrição, imagem, controle de disponibilidade e adicionais.
- Autenticação e Permissões de Usuários: Sistema de login seguro com diferentes perfis de usuário (Administrador, Garçom, Caixa, Cozinha), cada um com permissões específicas de acesso e funcionalidade.
- Sincronização em Tempo Real com Firestore: Assegura que todas as atualizações de pedidos, mesas e status reflitam automaticamente entre os painéis (Garçom, Cozinha, Caixa) sem a necessidade de recarregar a página, utilizando a capacidade de realtime do Firestore.

## Style Guidelines:

- Paleta de cores em esquema escuro ('Dark mode') com um tom de violeta vibrante para interatividade e elementos primários. Cor primária: HSL(250, 70%, 70%) convertida para hexadecimal #BE87F0. Essa cor será utilizada para CTAs e destaques importantes, simbolizando eficiência e modernidade.
- Cor de fundo será um tom de roxo-cinzento muito escuro, derivado do matiz da cor primária, com saturação baixa e brilho para o esquema escuro. HSL(250, 15%, 15%) convertida para hexadecimal #211F2E. Garante contraste com a cor primária e um visual sofisticado.
- Acentuação em um tom de azul claro e distinto para feedback visual secundário ou elementos interativos que necessitam de destaque. HSL(220, 80%, 70%) convertida para hexadecimal #99C2E6.
- Fontes escolhidas para combinar estética moderna com funcionalidade: 'Space Grotesk' (sans-serif) para títulos e cabeçalhos para uma sensação tecnológica e 'Inter' (sans-serif) para o corpo do texto e detalhes menores, garantindo excelente legibilidade e neutralidade.
- Uso de ícones simples, intuitivos e em estilo 'outline' ou preenchido monocromático, mantendo a consistência visual em todas as telas e facilitando a compreensão rápida para os usuários.
- Layout responsivo e profissional com cards modernos para organizar informações. Foco em interfaces otimizadas para toque e que funcionem eficientemente em tablets e celulares, seguindo um design minimalista.
- Animações suaves e sutis para transições de estado, como a atualização de status de pedidos ou o recebimento de novas informações. Isso oferece um feedback visual elegante sem interromper o fluxo de trabalho ou o desempenho.