# AssédioAki: textos legais e prompt para o VS Code

Rascunho para revisão jurídica antes de publicar.

---

## Parte 1: prompt para o VS Code

Salve este arquivo na pasta do projeto e cole no chat do Copilot:

> Leia o arquivo "AssedioAki textos legais e prompt.md". Sem mudar o sentido dos textos:
> 1. Crie duas telas acessíveis, "Política de Privacidade" (Parte 2) e "Termos de Uso" (Parte 3), com botão de voltar e o botão "Sair rápido" visível. Coloque links no rodapé, no menu "Mais" (inclusive no celular) e na janela de boas-vindas. Abrir as telas não pode exigir login nem apagar o que a pessoa já digitou.
> 2. No formulário de relato, antes do botão de enviar, adicione a caixa de consentimento da Parte 4: desmarcada por padrão e obrigatória para enviar.
> 3. No cadastro, troque "Concordo com as diretrizes de uso seguro" por "Li e aceito os Termos de Uso e a Política de Privacidade", com links.
> 4. Em index.html, remova das descrições a ideia de encaminhamento para autoridades: o site orienta, mas não envia relatos a ninguém.
> 5. Não mexa em Supabase, PIN, localização nem CSP. Antes de editar, liste o que vai mudar. Depois rode "npm run lint", "npm test" e "npm run build". Não faça commit nem push.

---

## Parte 2: Política de Privacidade

**Última atualização:** 13/12/2026

### Quem cuida dos seus dados
O AssédioAki é um projeto acadêmico. Os responsáveis são Graziele da Silva e Josué Monteiro de Sousa.
Contato para qualquer pedido sobre seus dados: admin@assedioaki.com.br

### O que o site não faz
O AssédioAki não é um canal oficial de denúncia e não envia seu relato à polícia nem a outros órgãos. Em perigo, ligue 190. Para denunciar, use o 180, o 181 ou a Delegacia Virtual de SC.

### Que dados tratamos e para quê

| Situação | Dados | Para quê |
|---|---|---|
| Relato | Título, descrição, tipo, data, cidade, local digitado, ponto no mapa (aproximado, exato ou nenhum, como você escolher), informações sobre quem fez e testemunhas, nome de arquivo anexado | Publicar o mapa e permitir que outras pessoas entendam o que está acontecendo |
| PIN | Guardado apenas como código embaralhado (hash) | Permitir que só você consulte, edite e apague o relato |
| Comentário | Apelido, texto, data e fuso horário | Troca de apoio entre visitantes |
| Conta (opcional) | Nome, e-mail, foto do Google (se usar), data do aceite | Identificar seu acesso |
| Contato e voluntariado | Nome, e-mail, mensagem, município e área de interesse | Responder você |
| Segurança | Registros de ações (data, tipo de aparelho, fuso horário e, se houver login, nome e e-mail) e um código derivado do endereço IP | Evitar abuso e excesso de envios |

### O que fica público
O título, a descrição, o tipo, a data, a cidade, o local digitado e o ponto no mapa (se você escolher mostrar) podem ser vistos por qualquer pessoa. Os comentários também. **Não escreva nomes, telefones, endereços ou detalhes que identifiquem você ou outra pessoa.**

As informações sobre quem fez e sobre testemunhas não são publicadas. Elas são guardadas codificadas com o seu PIN.

### Dados sensíveis e base legal
Um relato pode revelar informações sobre sua vida sexual, saúde ou outros dados sensíveis. Só tratamos esses dados com o seu consentimento específico (LGPD, art. 11, I), dado antes do envio. Registros de segurança são tratados com base no legítimo interesse de proteger o site e quem o usa. Contato e conta são tratados para atender ao seu pedido.

### Com quem os dados passam
Não vendemos dados e não usamos publicidade. O funcionamento depende de:
- **Supabase:** banco de dados e login;
- **Hostinger:** hospedagem do site e envio de e-mails;
- **Google:** login opcional e fontes de texto;
- **OpenStreetMap:** imagens do mapa;
- **unpkg:** arquivo de estilo do mapa;
- **GitHub Pages:** se você acessar o endereço de testes.

Alguns desses serviços podem tratar dados, como o endereço IP, fora do Brasil.

### O que fica salvo no seu aparelho
Não usamos cookies de publicidade nem de análise de acesso. Usamos o armazenamento do navegador para: rascunho do relato, códigos dos seus relatos, cópia dos relatos públicos, sessão de login, registros de ações, tamanho do texto e o aceite da janela de boas-vindas. Em aparelho compartilhado, use uma aba anônima ou limpe os dados do navegador. O botão "Sair rápido" não apaga o histórico nem esses dados.

### Por quanto tempo guardamos
- Relatos e comentários: até serem apagados por você ou pela moderação, ou até o fim do projeto.
- Código derivado do IP: cerca de 24 horas, apagado na limpeza seguinte.
- Mensagens de contato e voluntariado: até 12 meses.
- Registros de segurança: até 6 meses.
- Conta: até você pedir a exclusão.

### Seus direitos
Você pode pedir confirmação de que tratamos seus dados, acesso, correção, anonimização, bloqueio, exclusão, portabilidade, informação sobre compartilhamento e revogação do consentimento (LGPD, art. 18). Relatos podem ser apagados por você no site, com o código e o PIN. Para o restante, escreva para admin@assedioaki.com.br. Respondemos em até 15 dias. Se não ficar satisfeita, você pode procurar a ANPD (Autoridade Nacional de Proteção de Dados).

Sem o PIN, não conseguimos confirmar que um relato anônimo é seu. Podemos pedir outras informações antes de agir.

### Idade
O site é destinado a pessoas com 18 anos ou mais. Se você tem menos, fale com uma pessoa adulta de confiança, ligue 100 ou procure o Conselho Tutelar.

---

## Parte 3: Termos de Uso

**Última atualização:** 13/12/2026

1. **O que é.** Projeto acadêmico de acolhimento e orientação sobre violência de gênero em Santa Catarina. Não é serviço de emergência, não substitui boletim de ocorrência, advogada ou atendimento psicológico e não envia relatos a autoridades.
2. **Quem pode usar.** Pessoas com 18 anos ou mais.
3. **Seu relato.** Conte o que você viveu ou presenciou, com boa-fé. O que for público pode ser visto, copiado ou fotografado por outras pessoas.
4. **Não é permitido:** publicar nomes, telefones, documentos, endereços, perfis ou imagens que identifiquem alguém; acusar pessoas identificáveis; publicar informação falsa; ofender, ameaçar ou discriminar; fazer propaganda ou incluir links; tentar acessar o relato de outra pessoa.
5. **Moderação.** Podemos ocultar ou apagar conteúdo que descumpra estes termos. Para pedir a retirada de um conteúdo, escreva para admin@assedioaki.com.br.
6. **Seu PIN.** Guarde o código e o PIN. Não conseguimos recuperá-los.
7. **Limites.** O site pode ficar fora do ar, mudar ou ser encerrado. Os relatos não são investigados nem verificados por nós.
8. **Mudanças.** A data no topo indica a versão atual.

---

## Parte 4: caixa de consentimento no formulário

> [ ] Tenho 18 anos ou mais e autorizo o AssédioAki a tratar as informações deste relato, inclusive dados sensíveis. Sei que o título, a descrição, a cidade e o local ficam visíveis para quem visita o site. Li a **Política de Privacidade** e os **Termos de Uso**.
