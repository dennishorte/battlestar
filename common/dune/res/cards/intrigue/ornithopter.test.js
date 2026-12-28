'use strict'

const t = require('../../../testutil.js')
const card = require('./ornithopter.js')

const CRYSKNIFE_OBJ = {
  id: 'test-obj-crysknife',
  name: 'Test Objective: Crysknife',
  battleIcon: 'crysknife',
  isFirstPlayer: false,
}
const ORNITHOPTER_OBJ = {
  id: 'test-obj-ornithopter',
  name: 'Test Objective: Ornithopter',
  battleIcon: 'ornithopter',
  isFirstPlayer: false,
}

describe("ornithopter", () => {
  test('data', () => {
    expect(card.id).toBe("ornithopter")
    expect(card.name).toBe("Ornithopter")
    expect(card.source).toBe("Uprising")
    expect(card.compatibility).toBe("All")
  })

  test('plot: +1 Spice', () => {
    const game = t.fixture()
    t.setBoard(game, {
      dennis: { intrigue: ['Ornithopter'], spice: 0 },
    })
    game.run()

    expect(game.waiting.selectors[0].plotActions.map(p => p.title)).toContain('Ornithopter')
    t.playPlot(game, 'Ornithopter')

    const dennis = game.players.byName('dennis')
    expect(dennis.spice).toBe(1)
  })

  test('endgame: flips an Ornithopter battle-icon Conflict card for +1 VP', () => {
    const game = t.fixture()
    const skirmish = {
      id: 'conflict-skirmish-ornithopter',
      name: 'Skirmish',
      battleIcon: 'ornithopter',
    }
    t.setBoard(game, {
      // Trigger endgame via 10 VP. Dennis already has Ornithopter intrigue.
      dennis: { intrigue: ['Ornithopter'], vp: 10 },
      conflict: { wonCards: { dennis: [skirmish] }, flippedCardIds: { dennis: [] } },
      objectives: { dennis: CRYSKNIFE_OBJ },
    })
    game.run()

    // Ornithopter stays in hand for the endgame prompt. Reveal, then pass acquire.
    t.choose(game, 'Reveal Turn')
    // End-of-reveal plot offered again — pass to keep it for endgame.
    t.choose(game, 'Pass')
    t.choose(game, 'Continue')

    // Other players: each will be offered start-of-turn plot (auto-skips with
    // no plot intrigue) then must Reveal Turn. Drive through.
    let safety = 80
    while (safety-- > 0 && game.waiting) {
      const choices = t.currentChoices(game)
      if (choices.includes('Ornithopter') && game.state.phase !== 'player-turns') {
        t.choose(game, 'Ornithopter')
        break
      }
      if (choices.includes('Reveal Turn')) {
        t.choose(game, 'Reveal Turn')
      }
      else if (choices.includes('Pass')) {
        t.choose(game, 'Pass')
      }
      else if (choices.includes('Continue')) {
        t.choose(game, 'Continue')
      }
      else {
        // Acquisition prompts use chooseCards — Pass appears as a sentinel.
        break
      }
    }

    const dennis = game.players.byName('dennis')
    expect(dennis.vp).toBe(11)
    expect(game.state.conflict.flippedCardIds.dennis).toContain('conflict-skirmish-ornithopter')
  })

  test('endgame: flips a face-up Ornithopter Objective for +1 VP', () => {
    const game = t.fixture()
    t.setBoard(game, {
      dennis: { intrigue: ['Ornithopter'], vp: 10 },
      conflict: { wonCards: { dennis: [] }, flippedCardIds: { dennis: [] } },
      objectives: { dennis: ORNITHOPTER_OBJ },
    })
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Pass')
    t.choose(game, 'Continue')

    let safety = 80
    while (safety-- > 0 && game.waiting) {
      const choices = t.currentChoices(game)
      if (choices.includes('Ornithopter') && game.state.phase !== 'player-turns') {
        t.choose(game, 'Ornithopter')
        break
      }
      if (choices.includes('Reveal Turn')) {
        t.choose(game, 'Reveal Turn')
      }
      else if (choices.includes('Pass')) {
        t.choose(game, 'Pass')
      }
      else if (choices.includes('Continue')) {
        t.choose(game, 'Continue')
      }
      else {
        break
      }
    }

    expect(game.players.byName('dennis').vp).toBe(11)
    expect(game.state.conflict.flippedCardIds.dennis).toContain(ORNITHOPTER_OBJ.id)
  })

  test('endgame: with no eligible card, no VP gained', () => {
    const game = t.fixture()
    t.setBoard(game, {
      dennis: { intrigue: ['Ornithopter'], vp: 10 },
      conflict: { wonCards: { dennis: [] }, flippedCardIds: { dennis: [] } },
      objectives: { dennis: CRYSKNIFE_OBJ },
    })
    game.run()

    t.choose(game, 'Reveal Turn')
    t.choose(game, 'Pass')
    t.choose(game, 'Continue')

    let safety = 50
    let endgameReached = false
    while (safety-- > 0 && game.waiting) {
      const choices = t.currentChoices(game)
      if (choices.includes('Ornithopter')) {
        t.choose(game, 'Ornithopter')
        endgameReached = true
        break
      }
      if (choices.includes('Reveal Turn')) {
        t.choose(game, 'Reveal Turn')
      }
      else if (choices.includes('Pass')) {
        t.choose(game, 'Pass')
      }
      else if (choices.includes('Continue')) {
        t.choose(game, 'Continue')
      }
      else {
        break
      }
    }

    expect(endgameReached).toBe(true)
    const dennis = game.players.byName('dennis')
    // No flippable card → no VP from Ornithopter endgame.
    expect(dennis.vp).toBe(10)
  })
})
