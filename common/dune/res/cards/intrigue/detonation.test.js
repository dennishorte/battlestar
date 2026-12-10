'use strict'

const t = require('../../../testutil.js')
const selector = require('../../../../lib/selector.js')
const card = require('./detonation.js')

describe("detonation", () => {
  test('data', () => {
    expect(card.id).toBe("detonation")
    expect(card.name).toBe("Detonation")
    expect(card.source).toBe("Uprising")
    expect(card.compatibility).toBe("All")
    expect(card.count).toBe(2)
    expect(card.hasSandworms).toBe(true)
  })

  test('plot: blow the Shield Wall', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: true,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 0 },
    })
    game.run()

    expect(game.waiting.selectors[0].plotActions.map(p => p.title)).toContain('Detonation')
    t.playPlot(game, 'Detonation')

    expect(t.currentChoices(game)).toContain('Blow the Shield Wall')
    t.choose(game, 'Blow the Shield Wall')

    expect(game.state.shieldWall).toBe(false)
  })

  test('plot: deploy 4 troops from garrison to Conflict', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: false,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 5 },
    })
    game.run()

    t.playPlot(game, 'Detonation')
    expect(t.currentChoices(game)).toContain('Deploy up to 4 Troops to Conflict')
    t.choose(game, 'Deploy up to 4 Troops to Conflict')
    t.choose(game, 'Deploy 4')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(1)
    expect(game.state.conflict.deployedTroops.dennis).toBe(4)
  })

  test('plot: deploy is capped by garrison size', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: false,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 2 },
    })
    game.run()

    t.playPlot(game, 'Detonation')
    t.choose(game, 'Deploy up to 4 Troops to Conflict')
    const choices = t.currentChoices(game)
    expect(choices).toEqual(expect.arrayContaining(['Deploy 1', 'Deploy 2']))
    expect(choices).not.toContain('Deploy 3')
    expect(choices).not.toContain('Deploy 4')
    t.choose(game, 'Deploy 2')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(0)
    expect(game.state.conflict.deployedTroops.dennis).toBe(2)
  })

  test('plot: shield-wall option missing when shieldWall is already down', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: false,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 3 },
    })
    game.run()

    t.playPlot(game, 'Detonation')
    expect(t.currentChoices(game)).not.toContain('Blow the Shield Wall')
  })

  test('plot: deploying at end of Reveal Turn increases strength immediately', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: false,
      dennis: { handExact: [], intrigue: ['Detonation'], troopsInGarrison: 5 },
    })
    game.run()

    // Reveal first so strength is already set, then play from that decision.
    t.choose(game, 'Reveal Turn')

    expect(game.waiting.selectors[0].plotActions.map(p => p.title)).toContain('Detonation')
    t.playPlot(game, 'Detonation')
    t.choose(game, 'Deploy up to 4 Troops to Conflict')
    t.choose(game, 'Deploy 2')

    const dennis = game.players.byName('dennis')
    expect(game.state.conflict.deployedTroops.dennis).toBe(2)
    expect(dennis.strength).toBe(4)
  })

  test('plot: troops and dreadnoughts share one deploy dialog', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      shieldWall: false,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 3 },
    })
    game.testSetBreakpoint('after-round-start', (g) => {
      g.players.byName('dennis').setCounter('dreadnoughtsInGarrison', 2, { silent: true })
    })
    game.run()

    t.playPlot(game, 'Detonation')
    t.choose(game, 'Deploy up to 4 Troops to Conflict')

    const request = game.waiting.selectors[0]
    expect(request.title).toBe('Deploy troops to the Conflict')
    expect(request.count).toBe(2)
    expect(request.maxCost).toBe(4)
    expect(t.currentChoices(game)).toEqual(['Troops', 'Dreadnoughts'])
    expect(request.choices[0].choices.map(choice => choice.title)).toEqual([
      'Deploy 0 troops',
      'Deploy 1 troop',
      'Deploy 2 troops',
      'Deploy 3 troops',
    ])
    expect(request.choices[1].choices.map(choice => choice.title)).toEqual([
      'Deploy 0 dreadnoughts',
      'Deploy 1 dreadnought',
      'Deploy 2 dreadnoughts',
    ])
    expect(selector.validate(request, {
      title: request.title,
      selection: [
        { title: 'Troops', selection: ['Deploy 3 troops'] },
        { title: 'Dreadnoughts', selection: ['Deploy 2 dreadnoughts'] },
      ],
    }).valid).toBe(false)

    t.choose(game, 'Troops.Deploy 2 troops', 'Dreadnoughts.Deploy 2 dreadnoughts')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInGarrison).toBe(1)
    expect(dennis.dreadnoughtsInGarrison).toBe(0)
    expect(dennis.dreadnoughtsInConflict).toBe(2)
    expect(game.state.conflict.deployedTroops.dennis).toBe(2)
  })

  test('plot: a garrison of only dreadnoughts can still deploy', () => {
    const game = t.fixture({ useRiseOfIx: true })
    t.setBoard(game, {
      shieldWall: false,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 0 },
    })
    game.testSetBreakpoint('after-round-start', (g) => {
      g.players.byName('dennis').setCounter('dreadnoughtsInGarrison', 1, { silent: true })
    })
    game.run()

    t.playPlot(game, 'Detonation')
    expect(t.currentChoices(game)).toContain('Deploy up to 4 Troops to Conflict')
    t.choose(game, 'Deploy up to 4 Troops to Conflict')
    t.choose(game, 'Deploy 1 dreadnought')

    const dennis = game.players.byName('dennis')
    expect(dennis.dreadnoughtsInGarrison).toBe(0)
    expect(dennis.dreadnoughtsInConflict).toBe(1)
  })

  test('plot: pass declines both branches', () => {
    const game = t.fixture()
    t.setBoard(game, {
      shieldWall: true,
      dennis: { intrigue: ['Detonation'], troopsInGarrison: 5 },
    })
    game.run()

    t.playPlot(game, 'Detonation')
    t.choose(game, 'Pass')

    expect(game.state.shieldWall).toBe(true)
    expect(game.state.conflict.deployedTroops.dennis || 0).toBe(0)
    expect(game.players.byName('dennis').troopsInGarrison).toBe(5)
  })
})
