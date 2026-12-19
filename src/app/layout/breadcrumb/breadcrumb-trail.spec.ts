import { breadcrumbTrail, TrailContext } from './breadcrumb-trail';

const CONTEXT: TrailContext = {
  project: { id: '3', code: 'BR-040', description: 'Duplicação' },
  budget: { id: '12', description: 'Lote 1', projectId: '3' },
};

const labels = (url: string, context: TrailContext = CONTEXT) => breadcrumbTrail(url, context).map((crumb) => crumb.label);

describe('breadcrumbTrail', () => {
  it('telas gerais têm um nível só, sem link', () => {
    expect(breadcrumbTrail('/projetos', CONTEXT)).toEqual([{ label: 'Projetos' }]);
    expect(labels('/orcamentos')).toEqual(['Orçamentos']);
    expect(labels('/equipes')).toEqual(['Equipes de usuários']);
    expect(labels('/materiais')).toEqual(['Materiais (SICRO)']);
  });

  it('detalhe de tela geral volta à lista', () => {
    expect(breadcrumbTrail('/bdi/5', CONTEXT)).toEqual([
      { label: 'BDIs cadastrados', link: ['/bdi'] },
      { label: 'BDI' },
    ]);
    expect(labels('/itens-proprios/9/estrutura')).toEqual(['Itens próprios', 'Estrutura da composição própria']);
  });

  it('projeto e telas do projeto', () => {
    expect(breadcrumbTrail('/projetos/3', CONTEXT)).toEqual([
      { label: 'Projetos', link: ['/projetos'] },
      { label: 'BR-040' },
    ]);
    const team = breadcrumbTrail('/projetos/3/equipe', CONTEXT);
    expect(team.map((crumb) => crumb.label)).toEqual(['Projetos', 'BR-040', 'Equipe do projeto']);
    expect(team[1].link).toEqual(['/projetos', '3']);
  });

  it('orçamento com o projeto antes; telas do orçamento pelo título do menu', () => {
    expect(labels('/orcamentos/12')).toEqual(['Projetos', 'BR-040', 'Lote 1']);
    const abc = breadcrumbTrail('/orcamentos/12/curva-abc', CONTEXT);
    expect(abc.map((crumb) => crumb.label)).toEqual(['Projetos', 'BR-040', 'Lote 1', 'Curva ABC']);
    expect(abc[2].link).toEqual(['/orcamentos', '12']);
    expect(abc[3].link).toBeUndefined();
    expect(labels('/orcamentos/12/composicoes/0307731?servico=4')).toEqual([
      'Projetos', 'BR-040', 'Lote 1', 'Composição 0307731',
    ]);
    expect(labels('/orcamentos/12/planos-trabalho/7/cronograma')).toEqual([
      'Projetos', 'BR-040', 'Lote 1', 'Plano de trabalho', 'Cronograma do plano',
    ]);
    expect(breadcrumbTrail('/orcamentos/12/planos-trabalho/7/cronograma', CONTEXT)[3].queryParams).toEqual({ plano: '7' });
  });

  it('telas do orçamento abertas com ?orcamento=', () => {
    expect(labels('/ner?orcamento=12')).toEqual(['Projetos', 'BR-040', 'Lote 1', 'NER do orçamento']);
    expect(labels('/ner')).toEqual(['Cálculo de NER']);
  });

  it('sem os nomes carregados, usa o id', () => {
    expect(labels('/orcamentos/12', { project: null, budget: null })).toEqual(['Orçamentos', 'Orçamento 12']);
    expect(labels('/projetos/3', { project: null, budget: null })).toEqual(['Projetos', 'Projeto 3']);
  });

  it('rota desconhecida não tem breadcrumb', () => {
    expect(breadcrumbTrail('/qualquer', CONTEXT)).toEqual([]);
  });
});
