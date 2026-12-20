// Perguntas da home. O mesmo texto vai para a tela e para o FAQPage (schema) em routes/index.tsx:
// o Google só aceita FAQ marcado se a resposta estiver visível igual na página.
export const PERGUNTAS: {p: string; r: string}[] = [
  {p: 'O que a InovaSensor faz?',
    r: 'A InovaSensor coloca IA na operação de clínicas de odontologia estética e dermatologia. A gente mapeia a rotina da recepção, aplica IA na agenda, no WhatsApp e nos orçamentos, e capacita a equipe para usar no dia a dia.'},
  {p: 'O que é o Diagnóstico de 1 hora?',
    r: 'É uma conversa online de 1 hora. Olhamos como a agenda, o WhatsApp e os orçamentos da sua clínica funcionam hoje e mostramos onde estão as faltas, os buracos na agenda e o dinheiro parado. Para participar, não tem custo. O que a gente não faz é prometer resultado: é uma hora em cima dos seus números para ver se a conta fecha.'},
  {p: 'A IA responde o paciente sozinha?',
    r: 'Quem decide é a diretriz da sua clínica. A IA pode responder tudo que vocês liberarem, de horário e preparo a confirmação e retorno, e passa para a equipe o que a diretriz mandar passar.'},
  {p: 'Preciso trocar de sistema?',
    r: 'Não. Ninguém precisa trocar de sistema para começar. A gente parte da rotina e das ferramentas que a clínica já usa.'},
  {p: 'Tem teste grátis?',
    r: 'Não. Depois do Diagnóstico de 1 hora, se fizer sentido, você recebe uma proposta e depois vem a implantação.'},
  {p: 'Quanto custa?',
    r: 'O valor mensal é combinado depois do Diagnóstico de 1 hora, conforme o tamanho da operação. Você só decide depois de ver onde a IA entra na sua clínica.'},
  {p: 'Vocês pedem dados de pacientes?',
    r: 'Não. Para mapear a operação, a gente olha o processo. Não pedimos a ficha de ninguém.'},
];
