// Desenvolvimento: Cieslak Sistemas, jhonatan.cieslak94@gmail.com, +351 935 834 214
// Testes das regras puras do novo layout. Correr com `scripts/testar-logica.sh` (TypeScript da app + node:test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { OPINION_REASON, itemBadges, logoutBlockedText, opinionAvailability, ownsQueuedPunch, resolveTeam } from './rules';

describe('terminar sessão com picagens por enviar', () => {
  it('deixa sair com a fila vazia', () => {
    assert.equal(logoutBlockedText(0), null);
  });

  it('bloqueia com uma picagem e diz quantas', () => {
    assert.equal(logoutBlockedText(1), 'Tem 1 picagem por enviar. Ligue-se à rede para a enviar antes de terminar sessão.');
  });

  it('bloqueia com várias picagens e diz quantas', () => {
    assert.equal(logoutBlockedText(3), 'Tem 3 picagens por enviar. Ligue-se à rede para as enviar antes de terminar sessão.');
  });

  it('não bloqueia com valores inválidos', () => {
    assert.equal(logoutBlockedText(-1), null);
    assert.equal(logoutBlockedText(Number.NaN), null);
  });
});

describe('picagens da fila de cada pessoa', () => {
  it('conta as da pessoa com sessão', () => {
    assert.equal(ownsQueuedPunch({ colaborador_id: 'a' }, 'a'), true);
  });

  it('não envia nem conta as de outra pessoa', () => {
    assert.equal(ownsQueuedPunch({ colaborador_id: 'b' }, 'a'), false);
  });

  it('conta as antigas sem id e as que existem antes de haver sessão', () => {
    assert.equal(ownsQueuedPunch({}, 'a'), true);
    assert.equal(ownsQueuedPunch({ colaborador_id: 'b' }, null), true);
  });
});

describe('seletor de equipa', () => {
  const teams = [{ id: 't1', nome: 'Equipa A' }, { id: 't2', nome: 'Equipa B' }];

  it('usa a equipa escolhida', () => {
    assert.equal(resolveTeam(teams, 't2')?.id, 't2');
  });

  it('sem escolha usa a primeira', () => {
    assert.equal(resolveTeam(teams, null)?.id, 't1');
  });

  it('com uma escolha que já não existe usa a primeira', () => {
    assert.equal(resolveTeam(teams, 't9')?.id, 't1');
  });

  it('sem equipas devolve null', () => {
    assert.equal(resolveTeam([], 't1'), null);
  });
});

describe('parecer do chefe', () => {
  it('férias ou baixa que o chefe não decide: parecer possível', () => {
    assert.deepEqual(opinionAvailability('pedido', false), { allowed: true, reason: '' });
  });

  it('pedido que o chefe pode decidir: parecer desligado com explicação', () => {
    assert.deepEqual(opinionAvailability('pedido', true), { allowed: false, reason: OPINION_REASON.canDecide });
  });

  it('faltas e justificações: sem parecer (o servidor não o aceita)', () => {
    assert.deepEqual(opinionAvailability('ausencia', false), { allowed: false, reason: OPINION_REASON.absence });
  });

  it('correções de picagem: sem parecer', () => {
    assert.deepEqual(opinionAvailability('correcao', false), { allowed: false, reason: OPINION_REASON.correction });
  });
});

describe('badges por item', () => {
  it('sem badges do servidor (servidor antigo) fica tudo a 0', () => {
    assert.deepEqual(itemBadges(undefined), { tiles: { assinar: 0, correcoes: 0, mensagens: 0 }, historyPeriods: 0, nav: { painel: 0, historico: 0 } });
  });

  it('põe cada contagem no cartão certo e o menu é a soma', () => {
    const result = itemBadges({ documentos_por_assinar: 2, contratos_por_assinar: 1, saida_em_falta: 1, registos_por_confirmar: 1, mensagens: 3, periodos_por_confirmar: 2 });
    assert.deepEqual(result.tiles, { assinar: 3, correcoes: 1, mensagens: 3 });
    assert.equal(result.historyPeriods, 2);
    assert.deepEqual(result.nav, { painel: 7, historico: 2 });
  });

  it('ignora valores inválidos ou negativos', () => {
    assert.deepEqual(itemBadges({ mensagens: -1, saida_em_falta: Number.NaN }).nav, { painel: 0, historico: 0 });
  });
});
