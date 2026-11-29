const t = require('../testutil')

describe('Supply Exhaustion', () => {

  test('cannot recruit troop if none in supply', () => {
    const game = t.fixture()
    t.setBoard(game, {
      dennis: { troopsInSupply: 0, troopsInGarrison: 12 },
    })
    game.run()

    // Dennis visits Arrakeen which gives +1 troop — but supply is empty
    t.choose(game, 'Agent Turn.Reconnaissance')
    t.choose(game, 'Arrakeen')

    // After space effects, garrison and supply should be unchanged for troop recruitment
    const updatedDennis = game.players.byName('dennis')
    expect(updatedDennis.troopsInSupply).toBe(0)
    expect(updatedDennis.troopsInGarrison).toBe(12)

    const short = game.log.getLog().find(entry => entry.template && entry.template.includes('would recruit'))
    expect(short.template).toBe('{player} would recruit {amount} troop(s), but only has {supply} troop(s) in their supply')
    expect(short.args.amount.value).toBe(1)
    expect(short.args.supply.value).toBe(0)
    expect(game.log.getLog().some(entry => entry.template === '{player} recruits {amount} troop(s)')).toBe(false)
  })

  test('logs a partial recruit when supply is short', () => {
    const game = t.fixture()
    t.setBoard(game, {
      dennis: { troopsInSupply: 1, troopsInGarrison: 3, water: 2 },
    })
    game.run()

    // Research Station recruits 2 troops. Only 1 is in supply.
    t.choose(game, 'Agent Turn.Reconnaissance')
    t.choose(game, 'Research Station')

    const dennis = game.players.byName('dennis')
    expect(dennis.troopsInSupply).toBe(0)
    expect(dennis.troopsInGarrison).toBe(4)

    const short = game.log.getLog().find(entry => entry.template && entry.template.includes('would recruit'))
    expect(short.args.amount.value).toBe(2)
    expect(short.args.supply.value).toBe(1)
    const recruited = game.log.getLog().find(entry => entry.template === '{player} recruits {amount} troop(s)')
    expect(recruited.args.amount.value).toBe(1)
  })
})
