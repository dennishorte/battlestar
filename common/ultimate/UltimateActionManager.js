const { BaseActionManager } = require('../lib/game/index.js')
const selector = require('../lib/selector.js')

const { DogmaAction, EndorseAction } = require('./actions/Dogma.js')
const { DrawAction } = require('./actions/Draw.js')
const { MeldAction } = require('./actions/Meld.js')

const util = require('../lib/util.js')


class UltimateActionManager extends BaseActionManager {
  constructor(game) {
    super(game)
  }

  // Some actions are very complex, and so are separated into their own files
  dogma = DogmaAction
  draw = DrawAction
  endorse = EndorseAction
  meld = MeldAction

  /**
     Validates that a player can claim a specific achievement.
     Throws an Error if the player is not eligible.
   */
  _validateAchievementClaim(player, card, opts={}) {
    if (!card) {
      throw new Error('Achievement not found')
    }

    // Special achievements have their own eligibility check
    if (card.isSpecialAchievement) {
      if (card.zone.id !== 'achievements') {
        throw new Error(`${card.name} has already been claimed`)
      }
      if (card.checkPlayerIsEligible) {
        const reduceCost = this.game.findKarmasByTrigger(
          player,
          'reduce-special-achievement-requirements'
        ).length > 0
        if (!card.checkPlayerIsEligible(this.game, player, reduceCost)) {
          throw new Error(`Player is not eligible for ${card.name}`)
        }
      }
      return
    }

    // Standard achievements check age and score requirements
    if (!player.canClaimAchievement(card, opts)) {
      const topCardAge = player.highestTopAge({ reason: 'achieve' })
      const scoreCost = player.achievementCost(card)
      const currentScore = player.score(opts)

      const issues = []
      if (card.getAge() > topCardAge) {
        issues.push(`age requirement (need age ${card.getAge()}, have ${topCardAge})`)
      }
      if (scoreCost > currentScore) {
        issues.push(`score requirement (need ${scoreCost}, have ${currentScore})`)
      }

      throw new Error(`Not eligible for ${card.name}: ${issues.join(', ')}`)
    }
  }

  /**
     This is the Achieve Action, not just claiming an achievemenet as part of a dogma action.
   */
  achieveAction(player, arg, opts={}) {
    const _parseHiddenCardName = function(name) {
      return {
        expansion: name.substr(1,4),
        age: parseInt(name.substr(6)),
      }
    }

    let card
    let claimOpts = { ...opts }

    if (arg.startsWith('safe: ')) {
      const hiddenName = arg.substr(6)
      const { expansion, age } = _parseHiddenCardName(hiddenName)
      card = this
        .cards
        .byPlayer(player, 'safe')
        .find(c => c.expansion === expansion && c.getAge() === age)
    }
    else if (arg.startsWith('*')) {
      const { expansion, age } = _parseHiddenCardName(arg)
      claimOpts.expansion = expansion
      claimOpts.age = age
      claimOpts.isStandard = opts.nonAction ? false : true
      card = this
        .game
        .cards
        .byZone('achievements')
        .filter(card => !card.isSpecialAchievement && !card.isDecree)
        .find(c => c.getAge() === age && c.expansion === expansion)
    }
    else {
      card = this.cards.byId(arg)
    }

    // Validate eligibility before claiming
    this._validateAchievementClaim(player, card, claimOpts)

    // Claim the achievement
    if (arg.startsWith('safe: ')) {
      this.actions.claimAchievement(player, { card })
    }
    else if (arg.startsWith('*')) {
      this.actions.claimAchievement(player, { expansion: claimOpts.expansion, age: claimOpts.age, isStandard: claimOpts.isStandard })
    }
    else {
      this.actions.claimAchievement(player, { card })
    }
  }

  acted(player, opts={}) {
    if (!this.state.initializationComplete || !this.state.firstPicksComplete) {
      return
    }

    // Revealing cards never earns a share bonus. Any other action does,
    // when someone other than the leader carries out a non-demand effect.
    if (
      opts.share !== false
      && !this.state.dogmaInfo.isDemandEffect
      && this.state.dogmaInfo.acting
      && this.state.dogmaInfo.acting.name === player.name
      && !this.game.checkSameTeam(player, this.players.current())
    ) {
      this.state.dogmaInfo.shared = true
    }

    // Special handling for "The Big Bang"
    this.state.dogmaInfo.theBigBangChange = true

    ////////////////////////////////////////////////////////////
    // Color zones that have only one or fewer cards become unsplayed

    for (const player of this.players.all()) {
      for (const color of this.game.util.colors()) {
        const zone = this.zones.byPlayer(player, color)
        if (zone.cardlist().length < 2) {
          zone.splay = 'none'
        }
      }
    }

    ////////////////////////////////////////////////////////////
    // Check if any player has won

    // Some karmas create special handling for win conditions
    if (!this.state.wouldWinKarma) {
      for (const player of this.players.all()) {
        if (player.achievementCount().total >= this.game.getNumAchievementsToWin()) {
          this.game.youWin(player, 'achievements')
        }
      }
    }
  }

  auspice(player, card) {
    this.log.add({
      template: '{player} uses auspice on {card}',
      args: { player, card }
    })
    this.dogma(player, card, { auspice: true })
  }

  choose(player, choices, opts={}) {
    if (this.state.dogmaInfo.mayIsMust) {
      opts.min = Math.max(1, opts.min || 1)
    }

    const { decisionMaker, decisionMakerFor } = this.state.dogmaInfo
    const actor = (decisionMaker && decisionMakerFor && player.name === decisionMakerFor.name)
      ? decisionMaker
      : player

    const selected = super.choose(actor, choices, opts)
    this._logColorChoice(actor, selected, choices)
    return selected
  }

  // Color options are the only choices that need this. The log manager drops
  // the line when a later entry already names the color.
  _logColorChoice(player, selected, choices) {
    if (!Array.isArray(selected) || selected.length === 0 || !Array.isArray(choices)) {
      return
    }

    const colors = []
    for (const sel of selected) {
      const id = (sel && typeof sel === 'object') ? sel.id : sel
      const title = (sel && typeof sel === 'object') ? sel.title : sel
      const match = choices.find(choice =>
        choice && typeof choice === 'object'
        && choice.kind === 'color'
        && (choice.id === id || choice.title === title || choice.id === title)
      )
      if (!match) {
        return
      }
      colors.push(match.id ?? match.title)
    }

    this.log.noteColorChoice(player, colors)
  }

  chooseYesNo(player, title) {
    if (this.game.state.dogmaInfo.mayIsMust) {
      this.game.log.add({
        template: '{player} is being blackmailed, so must choose yes',
        args: { player }
      })
      return true
    }
    else {
      return super.chooseYesNo(player, title)
    }
  }

  chooseAge(player, ages, opts={}) {
    if (!ages) {
      ages = this.game.getAges()
    }
    else {
      ages = [...ages]
    }

    // Ages are bare numbers — _warnOnBareStrings is string-only so this is silent,
    // and bare numbers flow through selector validation untouched (tests pass
    // numeric ages directly).
    const selected = this.choose(player, ages, { min: 1, max: 1, ...opts, title: 'Choose Age' })
    if (selected) {
      return selected[0]
    }
  }

  chooseAndAchieve(player, choices, opts={}) {
    if (choices.length === 0) {
      this.log.add({
        template: 'There are no valid achievements to claim'
      })
    }

    // TODO: This doesn't properly hide the achievements in some cases, but it's complicated,
    //       so I'm punting for now.
    const selected = this.actions.chooseCards(
      player,
      choices,
      { ...opts, title: 'Choose Achievement' }
    )

    for (const card of selected) {
      this.claimAchievement(player, { card })
    }

    return selected
  }

  chooseAndJunkDeck(player, ages, opts={}) {
    const age = this.chooseAge(player, ages, {
      title: 'Choose a deck to junk',
      ...opts
    })

    if (age) {
      return this.actions.junkDeck(player, age)
    }
    else {
      return false
    }
  }

  chooseAndSplay(player, choices, direction, opts={}) {
    util.assert(direction, 'No direction specified for splay')

    if (!choices) {
      choices = this.util.colors()
    }

    choices = choices
      .filter(color => this.zones.byPlayer(player, color).splay !== direction)
      .filter(color => this.zones.byPlayer(player, color).cardlist().length > 1)

    if (choices.length === 0) {
      this.log.addNoEffect()
      return []
    }

    // Splaying is almost always optional
    if (!opts.count && !opts.min && !opts.max) {
      opts.min = 0
      opts.max = 1
    }

    const colorOptions = choices.map(color =>
      this.actions.option({ id: color, title: color, kind: 'color' })
    )
    const selections = this.choose(
      player,
      colorOptions,
      { ...opts, title: `Choose a color to splay ${direction}` }
    )
    if (selections.length === 0) {
      this.log.addDoNothing(player, 'splay')
      return []
    }
    else {
      const splayed = []
      for (const sel of selections) {
        const color = (sel && typeof sel === 'object') ? sel.id : sel
        splayed.push(this.actions.splay(player, color, direction))
      }
      return splayed
    }
  }

  chooseAndUnsplay(player, choices, opts={}) {
    const colorOptions = choices.map(color =>
      this.actions.option({ id: color, title: color, kind: 'color' })
    )
    const selections = this.choose(player, colorOptions, {
      title: 'Choose a color to unsplay',
      ...opts
    })
    for (const sel of selections) {
      const color = (sel && typeof sel === 'object') ? sel.id : sel
      this.unsplay(player, color)
    }
  }

  chooseByPredicate(player, cards, count, pred, opts={}) {
    if (opts.filter) {
      cards = this._applyChoiceFilter(player, cards, opts)
      if (cards.length === 0) {
        this.log.addNoEffect()
        return []
      }
      opts = { ...opts }
      delete opts.filter
    }

    let numRemaining = count
    let cardsRemaining = [...cards]
    let selected = []

    // A single highest/lowest card would otherwise be taken with no prompt.
    // During a demand transfer from a face-down zone, that skip tells everyone
    // the card was the only match. Skip the prompt only when this transfer
    // takes every card in the zone — that count is already visible.
    const demandPrompts = opts.forTransfer
      && this._shouldPromptHiddenDemandChoice(cards, opts, count)

    while (numRemaining > 0 && cardsRemaining.length > 0) {
      const choices = pred(cardsRemaining)
      cardsRemaining = cardsRemaining.filter(card => !choices.includes(card))

      const mustPrompt = demandPrompts && choices.length > 0
      if (choices.length <= numRemaining && !mustPrompt) {
        selected = selected.concat(choices)
        numRemaining -= choices.length
      }
      else {
        const chosen = this.chooseCards(player, choices, { count: numRemaining, ...opts })
        selected = selected.concat(chosen)
        numRemaining -= chosen.length
      }
    }

    return selected
  }

  chooseHighest(player, cards, count, opts={}) {
    return this.chooseByPredicate(player, cards, count, this.util.highestCards, opts)
  }

  chooseLowest(player, cards, count, opts={}) {
    return this.chooseByPredicate(player, cards, count, this.util.lowestCards, opts)
  }

  chooseBiscuit(player) {
    const choices = this.util.biscuitNames().map(name =>
      this.actions.option({ id: name, title: name, kind: 'biscuit' })
    )
    const selection = this.actions.choose(player, choices)[0]
    const biscuitName = (selection && typeof selection === 'object') ? selection.id : selection
    return this.util.biscuitNameToIcon(biscuitName)
  }

  chooseCards(player, cards, opts={}) {
    if (cards.length === 0 || opts.count === 0 || opts.max === 0) {
      this.log.addNoEffect()
      return []
    }

    // `filter` restricts which of `cards` are legal choices. If nothing is
    // legal, the rules require the player to reveal the hidden cards to
    // prove they cannot choose — unless `filterIsPublic` marks the filter
    // as checking only the card backs, which everyone can already see.
    if (opts.filter) {
      cards = this._applyChoiceFilter(player, cards, opts)
      if (cards.length === 0) {
        this.log.addNoEffect()
        return []
      }
      opts = { ...opts }
      delete opts.filter
    }

    // `forTransfer` is an internal flag, not a selector field.
    if (opts.forTransfer) {
      const takeCount = this._forcedTakeCount(cards, opts)
      const prompt = this._shouldPromptHiddenDemandChoice(cards, opts, takeCount)
      opts = { ...opts }
      delete opts.forTransfer
      if (prompt) {
        opts.noAutoRespond = true
      }
    }

    const choiceMap = cards.map(card => {
      if (card === 'auto') {
        // 'auto' is a special keyword used by createManyMethod that allows
        // players to skip manually ordering the actions on many cards.
        return { name: 'auto', card: 'auto' }
      }
      else if (!card.id) {
        card = this.cards.byId(card)
      }

      let cardIsHidden = opts.hidden || !card.visible(player)
      if (opts.visible) {
        cardIsHidden = false
      }

      if (cardIsHidden) {
        return { name: card.getHiddenName(this.game), card }
      }
      else {
        return { name: card.id, card }
      }
    })

    opts.title = opts.title || 'Choose Cards(s)'

    // Emit structured options: 'auto' becomes a sentinel-style option;
    // real cards carry {title, id, kind:'card'} so the engine dev warning
    // stays silent and the UI can route the chip without name fallback.
    const choices = choiceMap.map(m =>
      m.card === 'auto'
        ? { title: 'auto', id: 'auto', kind: 'sentinel' }
        : { title: m.name, id: m.name, kind: 'card' }
    )

    if (opts.hidden) {
      choices.sort((a, b) => {
        const at = typeof a === 'object' ? a.title : a
        const bt = typeof b === 'object' ? b.title : b
        return at.localeCompare(bt)
      })
    }

    let output

    while (true) {
      const selections = this.choose(player, choices, opts)

      if (selections.length === 0) {
        this.log.addDoNothing(player, 'select a card')
        return []
      }

      // Selections may be bare strings (legacy stored responses) or
      // structured {title, id} objects. Normalize to the lookup key (name).
      const selectedNames = selections.map(s => (typeof s === 'object' ? s.id : s))

      if (selectedNames.includes('auto')) {
        return ['auto']
      }
      else {
        output = []
        for (const name of selectedNames) {
          const mapping = choiceMap.find(m => m.name === name && !output.includes(m.card))
          output.push(mapping.card)
        }
      }

      if (opts.guard && !opts.guard(output)) {
        this.log.add({ template: 'invalid selection' })
        continue
      }
      else {
        break
      }
    }

    return output
  }

  // Applies opts.filter to a choice set. `cards` may contain card objects or
  // id strings; the 'auto' sentinel always survives. If nothing is legal,
  // the hidden source cards are revealed as proof (required selections only)
  // and the empty array is returned.
  _applyChoiceFilter(player, cards, opts) {
    const filtered = cards.filter(card => {
      if (card === 'auto') {
        return true
      }
      return opts.filter(card.id ? card : this.cards.byId(card))
    })
    if (filtered.length === 0) {
      this._proveNoValidCards(player, cards, opts)
    }
    return filtered
  }

  // Whether the player is required to make a selection. Optional selections
  // (min: 0, or max-only) can simply be declined, so they never require proof.
  // `numChoices` stands in for selector.choices.length so minMax can apply
  // its clamping. `required` overrides everything for callers without
  // min/max semantics (e.g. *Many bulk actions).
  _selectionIsRequired(opts, numChoices) {
    if (opts.required !== undefined) {
      return opts.required
    }
    // choose() applies mayIsMust by forcing min >= 1; do the same here.
    const min = this.state.dogmaInfo.mayIsMust ? Math.max(1, opts.min || 1) : opts.min
    return selector.minMax({ ...opts, min, choices: new Array(numChoices) }).min > 0
  }

  // How many of `cards` an automatic response would take. The engine takes
  // every offered card when the required minimum is at least that long, and
  // takes nothing otherwise. A real choice of some-but-not-all returns 0.
  _forcedTakeCount(cards, opts) {
    let min = opts.min
    if (this.state.dogmaInfo?.mayIsMust) {
      min = Math.max(1, min || 1)
    }
    const forced = selector.minMax({ ...opts, min, choices: cards }).min
    return forced >= cards.length ? cards.length : 0
  }

  // A demand that transfers from a face-down zone (hand, score, forecast,
  // safe, achievements) must not auto-pick unless every card in that zone
  // is taken. Auto-picking a smaller set tells every other player exactly
  // how many cards matched. The zone's size is already visible, so taking
  // the whole zone reveals nothing new.
  // `takeCount` is how many of `cards` will be taken with no real choice.
  // Zero valid cards still reveal and continue, via _proveNoValidCards.
  // Filters marked filterIsPublic only use the printed age and expansion,
  // which are already visible, so auto-picking those does not leak.
  // Games saved before version 6 auto-pick a single hidden match.
  // Version 6 always asks. Version 7 auto-takes when the whole zone is taken.
  _shouldPromptHiddenDemandChoice(cards, opts={}, takeCount=cards.length) {
    if (opts.filterIsPublic) {
      return false
    }
    const version = this.game.settings.version
    if (version != null && version < 6) {
      return false
    }
    if (!this.state.dogmaInfo?.isDemandEffect) {
      return false
    }

    const idsByZone = new Map()
    for (const card of cards) {
      const resolved = this._resolveChoiceCard(card)
      if (!resolved?.zone?.kind) {
        continue
      }
      const kind = resolved.zone.kind()
      if (kind !== 'private' && kind !== 'hidden') {
        continue
      }
      const zone = resolved.zone
      if (!idsByZone.has(zone.id)) {
        idsByZone.set(zone.id, { zone, ids: new Set() })
      }
      idsByZone.get(zone.id).ids.add(resolved.id)
    }

    if (idsByZone.size === 0) {
      return false
    }

    // Version 6 always asks, so a saved game keeps the prompt it already
    // recorded. Version 7 (and unversioned tests) may skip it.
    if (version != null && version < 7) {
      return true
    }

    // Leaving any offered card behind means the taken set is not the whole
    // zone, even if every offered card would have been a legal choice.
    if (takeCount < cards.length) {
      return true
    }

    for (const { zone, ids } of idsByZone.values()) {
      const zoneIds = new Set(zone.cardlist().map(card => card.id))
      const takenIsWholeZone = ids.size === zoneIds.size
        && [...ids].every(id => zoneIds.has(id))
      if (!takenIsWholeZone) {
        return true
      }
    }
    return false
  }

  _resolveChoiceCard(card) {
    if (!card || card === 'auto') {
      return null
    }
    if (card.zone) {
      return card
    }
    const id = typeof card === 'string' ? card : card.id
    if (!id || !this.cards.hasId(id)) {
      return null
    }
    return this.cards.byId(id)
  }

  // When a player is required to select cards but none of the options are
  // valid, the rules require them to reveal the hidden options to prove it.
  // E.g., a player demanded to return a red card from their hand must reveal
  // their hand if it contains no red cards.
  //
  // Filters marked `filterIsPublic` only inspect attributes printed on the
  // backs of the cards (age and expansion). Those backs are already visible
  // to everyone, so nothing is logged.
  _proveNoValidCards(player, cards, opts={}) {
    if (opts.filterIsPublic) {
      return
    }
    if (!this._selectionIsRequired(opts, cards.length)) {
      return
    }

    const hidden = cards
      .map(card => card.id ? card : (card === 'auto' ? null : this.cards.byId(card)))
      .filter(card => card && !card.revealed())
    if (hidden.length === 0) {
      return
    }

    const zoneNames = {
      hand: 'hand',
      score: 'score pile',
      safe: 'safe',
      forecast: 'forecast',
      achievements: 'achievements',
    }
    const names = util.array.distinct(hidden.map(card =>
      zoneNames[card.zone.name().split('.').pop()] || 'cards'
    ))

    this.log.add({
      template: `{player} reveals their ${names.join(' and ')} to show they have no valid card`,
      args: { player },
    })
    this.log.indent()
    this.revealMany(player, hidden, { ordered: true })
    this.log.outdent()
  }

  chooseColor(player, choices, opts={}) {
    if (!choices) {
      choices = this.util.colors()
    }
    const options = choices.map(color =>
      this.actions.option({ id: color, title: color, kind: 'color' })
    )
    const selection = this.choose(player, options, {
      title: 'Choose a color',
      ...opts,
    })[0]
    return (selection && typeof selection === 'object') ? selection.id : selection
  }

  chooseZone(player, zones) {
    if (zones.length === 0) {
      return undefined
    }

    const options = zones.map(zone =>
      this.actions.option({ id: zone.id, title: zone.id, kind: 'zone' })
    )
    const selection = this.game.actions.choose(player, options, {
      title: 'Choose a zone',
    })[0]
    const selectedId = (selection && typeof selection === 'object') ? selection.id : selection

    return this.game.zones.byId(selectedId)
  }

  claimAchievement(player, opts={}) {
    // Identify the card to be achieved
    const card = function() {
      // ...Sometimes, a card is passed directly
      if (opts.card) {
        return opts.card
      }

      // ...Sometimes, we get a specific card, by name
      else if (opts.name) {
        return this.cards.byId(opts.name)
      }

      // ...Sometimes, the player is just getting a standard achievement, by age and expansion
      else if (opts.age) {
        return this
          .game
          .cards
          .byZone('achievements')
          .filter(card => !card.isSpecialAchievement && !card.isDecree)
          .find(c => c.getAge() === opts.age && c.expansion === opts.expansion)
      }

      else {
        return undefined
      }
    }.call(this)

    if (!card) {
      throw new Error(`Unable to find achievement given opts: ${JSON.stringify(opts)}`)
    }

    // Special achievements can only be claimed from the achievements zone
    if (card.isSpecialAchievement && card.zone.id !== 'achievements') {
      this.log.add({
        template: `{card} has already been claimed`,
        args: { card }
      })
      return
    }

    // Handle karma
    const karmaKind = this.game.triggerKarma(player, 'achieve', { ...opts, card })
    if (karmaKind === 'would-instead') {
      this.acted(player)
      return
    }

    // Do the actual achievement claiming
    const source = card.zone
    this._moveAndLog(card, () => {
      card.moveTo(this.zones.byPlayer(player, 'achievements'))
    }, () => {
      this.log.add({
        template: '{player} achieves {card} from {zone}',
        args: { player, card, zone: source }
      })
    })

    this.acted(player)

    // Draw figures if the player claimed a standard achievement
    if (opts.isStandard && this.game.getExpansionList().includes('figs')) {
      const others = this
        .players
        .startingWith(player)
        .filter(other => !this.game.checkSameTeam(player, other))

      for (const opp of others) {
        this.draw(opp, { exp: 'figs' })
      }
    }

    return card
  }

  digArtifact(player, age) {
    const choices = []

    // Per the rules: skip empty ages "as if drawing", which keys off the
    // base deck. Then take from the arti deck at the resulting age, or
    // skip the dig if that arti deck is empty (or above max age).
    const maxAge = this.game.getMaxAge()
    let digAge = age
    while (digAge <= maxAge && this.cards.byDeck('base', digAge).length === 0) {
      digAge++
    }

    // Dig options
    if (this.cards.byPlayer(player, 'artifact').length > 0) {
      this.log.add({
        template: '{player} already has an artifact on display',
        args: { player }
      })
    }
    else if (digAge > maxAge || this.cards.byDeck('arti', digAge).length === 0) {
      this.log.add({
        template: `Artifacts deck for age ${digAge} is empty.`
      })
    }
    else {
      choices.push(this.actions.option({ id: 'dig', title: 'dig' }))
    }

    // Seize options use the original age — that's the value of the
    // covered-up card that triggered the dig event.
    const canSeize = this
      .players
      .other(player)
      .flatMap(player => this.cards.byPlayer(player, 'museum'))
      .filter(card => !card.isMuseum)
      .filter(card => card.getAge() === age)

    if (canSeize.length > 0) {
      choices.push({
        id: 'seize',
        title: 'seize',
        choices: canSeize.map(c => this.actions.cardOption(c)),
        min: 0
      })
    }

    if (choices.length === 0) {
      return
    }

    const chosen = this.choose(player, choices, {
      title: 'Choose artifact option'
    })[0]

    const chosenId = (chosen && typeof chosen === 'object')
      ? (chosen.id ?? chosen.title)
      : chosen
    if (chosenId === 'dig') {
      const card = this.zones.byDeck('arti', digAge).peek()
      card.moveTo(this.zones.byPlayer(player, 'artifact'))
      this.log.add({
        template: '{player} digs {card}',
        args: { player, card },
      })
      this.acted(player)
    }
    else if (chosenId === 'seize') {
      const seizePick = chosen.selection[0]
      const cardName = (seizePick && typeof seizePick === 'object') ? seizePick.id : seizePick
      const card = this.cards.byId(cardName)
      const museum = card.zone.cardlist().find(card => card.isMuseum)
      const originalOwner = card.owner
      const playerMuseumZone = this.zones.byPlayer(player, 'museum')
      card.moveTo(playerMuseumZone)
      museum.moveTo(playerMuseumZone)

      this.log.add({
        template: '{player} seizes {card} from {player2}',
        args: {
          player,
          card,
          player2: originalOwner
        }
      })
      this.acted(player)
      this.museumCheck(player)
    }
    else {
      throw new Error(`Unknown artifact action: ${chosen} (${chosen.title})`)
    }
  }

  foreshadow = UltimateActionManager.insteadKarmaWrapper('foreshadow', (player, card) => {
    const zoneLimit = player.forecastLimit()
    const target = this.zones.byPlayer(player, 'forecast')

    if (target.cardlist().length >= zoneLimit) {
      this.log.add({
        template: '{player} has reached the limit for their forecast',
        args: { player },
      })
      return
    }
    else {
      const source = card.zone
      this._moveAndLog(card, () => card.moveTo(target), () => {
        this.log.add({
          template: '{player} foreshadows {card} from {zone}',
          args: { player, card, zone: source }
        })
      })

      this.acted(player)
      return card
    }
  })

  junk = UltimateActionManager.insteadKarmaWrapper('junk', (player, card) => {
    // Museum cards aren't really cards — they belong to the achievements area and
    // should be returned there rather than junked.
    if (card.isMuseum) {
      return this.return(player, card)
    }

    this.log.add({
      template: '{player} junks {card}',
      args: { player, card }
    })

    const junkedCard = card.moveTo(this.zones.byId('junk'))

    // Only mark this player as having acted if something actually changed
    if (junkedCard) {
      this.acted(player)
    }

    // Check if any of the city junk achievements are triggered
    if (card.checkHasBiscuit(';')) {
      this.claimAchievement(player, { name: 'Glory' })
    }

    if (card.checkHasBiscuit(':')) {
      this.claimAchievement(player, { name: 'Victory' })
    }

    return junkedCard
  })

  junkAvailableAchievement(player, ages, opts={}) {
    if (!Array.isArray(ages)) {
      ages = [ages]
    }

    const eligible = ages.flatMap(age => player.availableAchievementsByAge(age))

    const card = this.chooseCards(player, eligible, {
      title: 'Choose an achievement to junk',
      hidden: true,
      ...opts
    })[0]

    if (card) {
      return this.junk(player, card)
    }
  }

  junkDeck(player, age, opts={}) {
    if (age < this.game.getMinAge() || age > this.game.getMaxAge()) {
      this.log.add({
        template: 'No deck of age {age}',
        args: { age }
      })
      return
    }

    const exp = opts.exp || 'base'
    const cards = this.cards.byDeck(exp, age)
    if (cards.length === 0) {
      this.log.add({
        template: 'The {age} deck is already empty.',
        args: { age },
      })
      return false
    }

    let doJunk = true
    if (opts.optional) {
      doJunk = this.chooseYesNo(player, `Junk the ${age} deck?`)
    }

    if (doJunk) {
      this.log.add({
        template: '{player} moves all cards in {exp} {age} deck to the junk',
        args: { player, age, exp }
      })

      this.junkMany(player, cards, { ordered: true })
      return true
    }
    else {
      this.log.add({
        template: '{player} chooses not to junk the {age} deck',
        args: { player, age }
      })
      return false
    }
  }

  return = UltimateActionManager.insteadKarmaWrapper('return', (player, card, opts={}) => {
    if (!opts.silent) {
      this.log.add({
        template: '{player} returns {card}',
        args: { player, card }
      })
    }

    card.moveHome()
    this.acted(player)
    return card
  })

  reveal = UltimateActionManager.insteadKarmaWrapper('reveal', (player, card) => {
    card.reveal()
    this.log.add({
      template: '{player} reveals {card}',
      args: { player, card }
    })
    this.acted(player, { share: false })
    return card
  })

  rotate(player, card) {
    // Only rotate cards if they are in the artifact zone.
    if (!card.zone.isArtifactZone()) {
      this.log.add({
        template: '{card} is not in the artifact zone, so cannot be rotated',
        args: { card },
      })
      return
    }

    // Get a museum
    const museum = this.game.getAvailableMuseums().sort((l, r) => l.name.localeCompare(r.name))[0]

    // If there are no museums, rotate the card into the player's hand
    if (!museum) {
      this.log.add({
        template: 'There are no available museums. {card} rotates to the hand of {player}.',
        args: { card, player }
      })
      card.moveTo(this.zones.byPlayer(player, 'hand'))
      return
    }

    // Otherwise, move the museum into the player's zone and place the card onto it
    this.log.add({
      template: '{card} rotates into a musuem',
      args: { card }
    })
    museum.moveTo(this.zones.byPlayer(player, 'museum'))
    card.moveTo(this.zones.byPlayer(player, 'museum'))

    this.museumCheck(player)
  }

  museumCheck(player) {
    // If there are no more available museums, do a museum check
    if (this.game.getAvailableMuseums().length === 0) {
      this.log.add({
        template: 'There are no available museums; doing a museum check.'
      })

      // The single player with the most museums claims one
      const museumCounts = this
        .players
        .all()
        .map(p => ({
          player: p,
          count: this.cards.byPlayer(p, 'museum').length / 2,
        }))
        .sort((l, r) => r.count - l.count)

      if (museumCounts[0].count > museumCounts[1].count) {
        const playerWithTheMost = museumCounts[0].player
        this.log.add({
          template: '{player} has the most museums',
          args: { player: playerWithTheMost }
        })
        const museumToClaim = this.cards.byPlayer(playerWithTheMost, 'museum').find(card => card.isMuseum)
        this.claimAchievement(playerWithTheMost, { card: museumToClaim })

        // If so, return all cards on museums and all other museum cards
        const cardsToReturn = this
          .players
          .all()
          .flatMap(p => this.cards.byPlayer(p, 'museum'))

        const museumsToReturn = cardsToReturn.filter(card => card.isMuseum)
        const othersToReturn = cardsToReturn.filter(card => !card.isMuseum)

        this.actions.returnMany(player, museumsToReturn, { ordered: true })
        this.actions.returnMany(player, othersToReturn)
      }
    }
  }

  safeguard = UltimateActionManager.insteadKarmaWrapper('safeguard', (player, card) => {
    const safeLimit = player.safeLimit()
    const safeZone = this.zones.byPlayer(player, 'safe')

    if (safeZone.cardlist().length >= safeLimit) {
      this.log.add({
        template: '{player} has reached their safe limit',
        args: { player }
      })
      return
    }

    this.log.add({
      template: '{player} safeguards {card} from {zone}',
      args: { player, card, zone: card.zone },
    })

    const moved = card.moveTo(safeZone)

    if (moved) {
      this.acted(player)
    }

    return card
  })

  safeguardAvailableAchievement(player, age) {
    const availableAchievements = player.availableAchievementsByAge(age)

    if (availableAchievements.length === 0) {
      this.log.add({ template: 'No available achievements of age ' + age })
    }
    else {
      this.safeguard(player, availableAchievements[0])
    }
  }

  score = UltimateActionManager.insteadKarmaWrapper('score', (player, card) => {
    const target = this.zones.byPlayer(player, 'score')
    this._moveAndLog(card, () => card.moveTo(target), () => {
      this.log.add({
        template: '{player} scores {card}',
        args: { player, card }
      })
    })
    this.state.scoreCount[player.name] += 1
    this.acted(player)
    return card
  })

  splay(player, color, direction, opts={}) {
    util.assert(direction, 'No direction specified for splay')

    const owner = opts.owner || player

    const zone = this.zones.byPlayer(owner, color)
    if (zone.cardlist().length < 2) {
      this.log.add({
        template: `Cannot splay ${color} ${direction}`
      })
      return
    }

    // A color cannot be replayed in the same direction it is already splayed
    if (zone.splay === direction) {
      this.log.add({
        template: `{zone} is already splayed ${direction}`,
        args: { zone }
      })
      return
    }

    // Karmas don't trigger if someone else is splaying your cards.
    if (owner.name === player.name) {
      const karmaKind = this.game.triggerKarma(player, 'splay', { ...opts, color, direction })
      if (karmaKind === 'would-instead') {
        this.acted(player)
        return
      }
    }

    // Perform the actual splay
    if (zone.splay !== direction) {
      zone.splay = direction

      if (player.name === owner.name) {
        this.log.add({
          template: '{player} splays {color} {direction}',
          args: { player, color, direction }
        })
      }

      else {
        this.log.add({
          template: "{player} splays {player2}'s {color} {direction}",
          args: { player, player2: owner, color, direction }
        })
      }

      this.acted(player)
    }

    this._maybeDrawCity(owner)

    return color
  }

  /**
     In addition to a zone, target can be a dict with the following format:
     {
       toBoard: true,
       player: PlayerObject
     }
   */
  transfer(player, card, target, opts={}) {
    if (target.toBoard) {
      target = this.zones.byPlayer(target.player, card.color)
    }

    // TODO: Figure out how to make insteadKarmaWrapper work with this
    const karmaKind = this.game.triggerKarma(player, 'transfer', { ...opts, card, target })
    if (karmaKind === 'would-instead') {
      this.acted(player)
      return
    }

    this._moveAndLog(card, () => card.moveTo(target, 0), () => {
      this.log.add({
        template: '{player} transfers {card} to {zone}',
        args: { player, card, zone: target }
      })
    })
    this.acted(player)
    return card
  }

  tuck = UltimateActionManager.insteadKarmaWrapper('tuck', (player, card) => {
    const target = this.zones.byPlayer(player, card.color)
    card.moveTo(target)
    this.log.add({
      template: '{player} tucks {card}',
      args: { player, card }
    })
    this.state.tuckCount[player.name] += 1
    if (card.color === 'green') {
      util.array.pushUnique(this.state.tuckedGreenForPele, player)
    }
    this.acted(player)

    return card
  })

  unsplay(player, colorOrZone) {
    const zone = typeof colorOrZone === 'string' ? this.zones.byPlayer(player, colorOrZone) : colorOrZone

    if (zone.splay === 'none') {
      this.log.add({
        template: '{zone} is already unsplayed',
        args: { zone }
      })
    }
    else {
      this.log.add({
        template: '{player} unsplays {zone}',
        args: { player, zone }
      })
      zone.splay = 'none'
      this.acted(player)
      return colorOrZone
    }
  }

  exchangeCards(player, cards1, cards2, zone1, zone2) {
    cards1 = cards1 || []
    cards2 = cards2 || []

    const karmaKind = this.game.triggerKarma(player, 'exchange', { cards1, cards2, zone1, zone2 })
    if (karmaKind === 'would-instead') {
      this.acted(player)
      return 'would-instead'
    }

    const viewers = new Set()
    if (player?.name) {
      viewers.add(player.name)
    }
    for (const zone of [zone1, zone2]) {
      const owner = zone && zone.owner()
      if (owner?.name) {
        viewers.add(owner.name)
      }
    }

    const zoneLabel = (zone) => {
      if (!zone) {
        return 'somewhere'
      }
      const owner = zone.owner()
      const short = String(zone.name() || zone.id || 'zone').split('.').pop()
      return owner?.name ? `${owner.name}'s ${short}` : short
    }

    this.log.add({
      template: '{player} exchanges {cards} from {from1} for {cards2} from {from2}',
      redacted: '{player} exchanges {count1} cards from {from1} for {count2} cards from {from2}',
      visibility: [...viewers],
      args: {
        player,
        cards: cards1,
        cards2,
        from1: zoneLabel(zone1),
        from2: zoneLabel(zone2),
        count1: cards1.length,
        count2: cards2.length,
      }
    })

    let acted = false

    for (const card of cards1) {
      acted = Boolean(card.moveTo(zone2)) || acted
    }
    for (const card of cards2) {
      acted = Boolean(card.moveTo(zone1)) || acted
    }

    if (acted) {
      this.acted(player)
    }
  }

  exchangeZones(player, zone1, zone2) {
    this.exchangeCards(player, zone1.cardlist(), zone2.cardlist(), zone1, zone2)
  }

  selfExecute(executingCard, player, card, opts={}) {
    // Cards with no dogma effects (e.g. Cities) cannot be self-executed or
    // super-executed: nothing happens.
    if (!card.checkHasDogma()) {
      this.log.add({
        template: '{card} has no dogma effects, so nothing happens',
        args: { card },
      })
      return
    }

    const topCard = this.cards.top(player, card.color)
    const isTopCard = topCard && topCard.name === card.name

    opts.selfExecutor = player

    this.log.add({
      template: '{player} will {kind}-execute {card}',
      args: {
        player,
        card,
        kind: (opts.superExecute ? 'super' : 'self'),
      }
    })

    this.game.trackChainRule(player, executingCard, card)

    // Save the outer acting player so nested executeDogmaEffect doesn't clobber it.
    // Without this, the nested effect clears dogmaInfo.acting, causing acted() calls
    // after the self-execute to fail the sharing check.
    const savedActing = this.game.state.dogmaInfo.acting

    const savedDecisionMaker = this.game.state.dogmaInfo.decisionMaker
    const savedDecisionMakerFor = this.game.state.dogmaInfo.decisionMakerFor

    if (opts.decisionMaker) {
      this.game.state.dogmaInfo.decisionMaker = opts.decisionMaker
      this.game.state.dogmaInfo.decisionMakerFor = player
      this._grantDecisionMakerVisibility(player, opts.decisionMaker)
    }

    // Do all visible echo effects in this color.
    if (isTopCard) {
      const cards = this
        .cards.byPlayer(player, card.color)
        .filter(other => other.id !== card.id)
        .reverse()
      for (const other of cards) {
        this.game.executeAllEffects(player, other, 'echo', opts)
      }
    }

    // Make sure everyone can see the card being executed.
    else {
      this.reveal(player, card)
    }

    // Do the card's echo effects.
    this.game.executeAllEffects(player, card, 'echo', opts)

    // Do the card's dogma effects.
    if (opts.superExecute) {
      // Demand all opponents
      opts.demanding = this.players.opponents(player)
    }
    this.game.executeAllEffects(player, card, 'dogma', opts)

    if (opts.decisionMaker) {
      this._revokeDecisionMakerVisibility(player, opts.decisionMaker)
    }
    this.game.state.dogmaInfo.decisionMaker = savedDecisionMaker
    this.game.state.dogmaInfo.decisionMakerFor = savedDecisionMakerFor

    // Restore the outer acting player.
    this.game.state.dogmaInfo.acting = savedActing

    this.game.finishChainEvent(player)
  }

  superExecute(executingCard, player, card) {
    this.selfExecute(executingCard, player, card, { superExecute: true })
  }

  _grantDecisionMakerVisibility(player, decisionMaker) {
    for (const zoneName of ['hand', 'score', 'forecast']) {
      const zone = this.zones.byPlayer(player, zoneName)
      for (const card of zone.cardlist()) {
        card.show(decisionMaker)
      }
    }
  }

  _revokeDecisionMakerVisibility(player, decisionMaker) {
    for (const zoneName of ['hand', 'score', 'forecast']) {
      const zone = this.zones.byPlayer(player, zoneName)
      for (const card of zone.cardlist()) {
        util.array.remove(card.visibility, decisionMaker)
      }
    }
  }

  foreshadowMany = UltimateActionManager.createManyMethod('foreshadow', 2)
  junkMany = UltimateActionManager.createManyMethod('junk', 2)
  meldMany = UltimateActionManager.createManyMethod('meld', 2)
  revealMany = UltimateActionManager.createManyMethod('reveal', 2)
  returnMany = UltimateActionManager.createManyMethod('return', 2)
  safeguardMany = UltimateActionManager.createManyMethod('safeguard', 2)
  scoreMany = UltimateActionManager.createManyMethod('score', 2)
  transferMany = UltimateActionManager.createManyMethod('transfer', 3)
  tuckMany = UltimateActionManager.createManyMethod('tuck', 2)

  chooseAndForeshadow = UltimateActionManager.createChooseAndMethod('foreshadowMany', 2)
  chooseAndJunk = UltimateActionManager.createChooseAndMethod('junkMany', 2)
  chooseAndMeld = UltimateActionManager.createChooseAndMethod('meldMany', 2)
  chooseAndReveal = UltimateActionManager.createChooseAndMethod('revealMany', 2)
  chooseAndReturn = UltimateActionManager.createChooseAndMethod('returnMany', 2)
  chooseAndSafeguard = UltimateActionManager.createChooseAndMethod('safeguardMany', 2)
  chooseAndScore = UltimateActionManager.createChooseAndMethod('scoreMany', 2)
  chooseAndTransfer = UltimateActionManager.createChooseAndMethod('transferMany', 3)
  chooseAndTuck = UltimateActionManager.createChooseAndMethod('tuckMany', 2)

  drawAndForeshadow = UltimateActionManager.createDrawAndMethod('foreshadow', 2)
  drawAndJunk = UltimateActionManager.createDrawAndMethod('junk', 2)
  drawAndMeld = UltimateActionManager.createDrawAndMethod('meld', 2)
  drawAndReveal = UltimateActionManager.createDrawAndMethod('reveal', 2)
  drawAndReturn = UltimateActionManager.createDrawAndMethod('return', 2)
  drawAndSafeguard = UltimateActionManager.createDrawAndMethod('safeguard', 2)
  drawAndScore = UltimateActionManager.createDrawAndMethod('score', 2)
  drawAndTuck = UltimateActionManager.createDrawAndMethod('tuck', 2)


  ////////////////////////////////////////////////////////////////////////////////
  // Order detection for *Many methods

  _orderMatters(player, verb, cards, target) {
    // 1. Same-color check (meld/tuck/transfer-to-board): if 2+ cards share a color,
    //    order determines which ends up on top (affecting dogma, visible biscuits, karma).
    if (verb === 'meld' || verb === 'tuck' || (verb === 'transfer' && target?.toBoard)) {
      const colors = cards.map(c => c.color)
      if (colors.length !== new Set(colors).size) {
        return true
      }
    }

    // 2. Zone-limit check: if more cards than available slots, order determines
    //    which cards make it in vs which are dropped.
    if (this._zoneLimitExceeded(player, verb, cards, target)) {
      return true
    }

    // 3. Direct karma check: if any karma triggers on this verb, order could matter.
    //    findKarmasByTrigger returns [] when karmaDepth > 0, so actions inside karma
    //    effects auto-order for free.
    if (this.game.findKarmasByTrigger(player, verb).length > 0) {
      return true
    }

    // 4. Indirect achievement chain: if the verb can trigger claimAchievement as a
    //    side effect, and any 'achieve' karma exists, order matters.
    if (this._couldTriggerAchievement(verb, cards)) {
      if (this.game.findKarmasByTrigger(player, 'achieve').length > 0) {
        return true
      }
    }

    // 5. Uncovering a figure: if removing a card from a color zone would reveal a
    //    figure with karma triggers matching the verb or 'achieve', order matters.
    const relevantTriggers = [verb]
    if (this._couldTriggerAchievement(verb, cards)) {
      relevantTriggers.push('achieve')
    }
    if (this._couldRevealRelevantFigure(cards, relevantTriggers)) {
      return true
    }

    return false
  }

  _couldTriggerAchievement(verb, cards) {
    if (verb === 'junk') {
      return cards.some(c => c.checkHasBiscuit(';') || c.checkHasBiscuit(':'))
    }
    if (verb === 'meld') {
      return cards.some(c => c.checkHasBiscuit('<') || c.checkHasBiscuit('>') || c.checkHasBiscuit('^'))
    }
    return false
  }

  _couldRevealRelevantFigure(cards, relevantTriggers) {
    // Group cards by their color zone (only cards currently on a color zone)
    const cardsByZone = new Map()
    for (const card of cards) {
      const zone = card.zone
      if (zone.isColorZone()) {
        if (!cardsByZone.has(zone)) {
          cardsByZone.set(zone, new Set())
        }
        cardsByZone.get(zone).add(card)
      }
    }

    // For each zone with cards being removed, check if any card that could be
    // temporarily on top during intermediate removal steps is a relevant figure.
    // Walk from top: all removal-set cards in the prefix could be briefly exposed
    // as top (once cards above them are removed first), plus the first non-removal
    // card which is the final top after all removals.
    for (const [zone, removalSet] of cardsByZone) {
      const cardlist = zone.cardlist()
      for (const card of cardlist) {
        if (card.checkIsFigure()) {
          for (const trigger of relevantTriggers) {
            if (card.getKarmaInfo(trigger).length > 0) {
              return true
            }
          }
        }
        // Stop at the first card not being removed — it can't be passed through
        if (!removalSet.has(card)) {
          break
        }
      }
    }

    return false
  }

  _zoneLimitExceeded(player, verb, cards, target) {
    // Determine the target zone for zone-limited verbs
    let zone, limitFn
    if (verb === 'foreshadow') {
      zone = this.game.zones.byPlayer(player, 'forecast')
      limitFn = () => player.forecastLimit()
    }
    else if (verb === 'safeguard') {
      zone = this.game.zones.byPlayer(player, 'safe')
      limitFn = () => player.safeLimit()
    }
    else if (verb === 'transfer' && target?.id) {
      // Transfer to a specific zone — check if it's forecast or safe
      const targetPlayer = target.player?.()
      if (targetPlayer && target.id.endsWith('.forecast')) {
        zone = target
        limitFn = () => targetPlayer.forecastLimit()
      }
      else if (targetPlayer && target.id.endsWith('.safe')) {
        zone = target
        limitFn = () => targetPlayer.safeLimit()
      }
    }

    if (zone && limitFn) {
      const available = limitFn() - zone.cardlist().length
      if (cards.length > available) {
        return true
      }
    }
    return false
  }


  ////////////////////////////////////////////////////////////////////////////////
  // Helper methods for creating common classes of action

  static createManyMethod(verb, numArgs) {
    return function(...args) { //player, cards, opts={}) {
      const player = args[0]
      const opts = args[numArgs] || {}

      // `filter` restricts which cards are acted on. If nothing matches, the
      // rules require the player to reveal the hidden cards to prove it —
      // unless `filterIsPublic` marks the filter as checking only the card
      // backs, which everyone can already see. Bulk actions have no min/max,
      // so they are required unless the caller explicitly opts out with
      // `required: false`.
      if (opts.filter) {
        args[1] = this._applyChoiceFilter(player, args[1], { required: true, ...opts })
        if (args[1].length === 0) {
          this.log.addNoEffect()
          return []
        }
      }

      const cards = args[1]

      const results = []
      // `ordered`: caller already sorted the cards — process in array order, no prompts.
      // `chooseOrder`: order matters for reasons the _orderMatters heuristic can't see
      //   (e.g. Alchemy: returning to deck affects future draws) — always prompt, and
      //   don't offer the 'auto' shortcut since accepting it would defeat the point.
      let auto = opts.ordered || false
      const forceChoose = !auto && (opts.chooseOrder || false)
      let remaining = [...cards]
      const startZones = Object.fromEntries(remaining.map(c => [c.id, c.zone]))

      if (!auto && !forceChoose && remaining.length > 1) {
        auto = !this._orderMatters(player, verb, remaining, args[2])
      }

      while (remaining.length > 0) {
        // Check if any cards in 'remaining' have been acted on by some other force (karma effect).
        remaining = remaining.filter(c => c.zone.id === startZones[c.id].id)
        if (remaining.length === 0) {
          break
        }

        let next
        if (auto || remaining.length === 1) {
          next = remaining[0]
        }
        else {
          const choices = forceChoose ? remaining : remaining.concat(['auto'])
          next = this.chooseCard(
            player,
            choices,
            { title: `Choose a card to ${verb} next.` },
          )
        }

        if (next === 'auto') {
          auto = true
          continue
        }

        remaining = remaining.filter(card => card !== next)
        const singleArgs = [...args]
        singleArgs[1] = next
        const result = this[verb](...singleArgs)
        if (result !== undefined) {
          results.push(result)
        }
      }
      return results
    }
  }

  static createChooseAndMethod(manyFuncName, numArgs) {
    return function(...args) {
      const player = args[0]
      const choices = args[1]
      const opts = args[numArgs] || {}

      const titleVerb = manyFuncName.slice(0, -4).toLowerCase()
      opts.title = opts.title || `Choose card(s) to ${titleVerb}`

      const chooseOpts = manyFuncName === 'transferMany'
        ? { ...opts, forTransfer: true }
        : opts
      const cards = this.chooseCards(player, choices, chooseOpts)
      if (cards) {
        if (opts.reveal) {
          this.revealMany(player, cards)
        }

        const actionArgs = [...args]
        actionArgs[1] = cards
        // `filter` was already applied by chooseCards; the *Many method must
        // not re-filter the selection (or re-run the empty-set proof).
        if (opts.filter) {
          const manyOpts = { ...opts }
          delete manyOpts.filter
          actionArgs[numArgs] = manyOpts
        }
        return this[manyFuncName](...actionArgs)
      }
      else {
        return []
      }
    }
  }

  static createDrawAndMethod(verb, numArgs) {
    return function(...args) {
      const player = args[0]
      const age = args[1]
      const opts = args[numArgs] || {}

      let doAction = true
      if (opts.optional) {
        doAction = this.chooseYesNo(player, `Do you want to ${verb}?`)
      }

      if (doAction) {
        const card = this.game.actions.draw(player, { ...opts, age })
        if (card) {
          return this[verb](player, card, opts)
        }
      }
    }
  }

  static insteadKarmaWrapper(actionName, impl) {
    return function(player, card, opts={}) {
      const karmaKind = this.game.triggerKarma(player, actionName, { ...opts, card })
      if (karmaKind === 'would-instead') {
        this.acted(player)
        return
      }

      return impl.call(this, player, card, opts)
    }
  }


  ////////////////////////////////////////////////////////////////////////////////
  // Helper functions

  // Log after a move, but keep the card named if anyone could see it before
  // or after. Logging only after the move hides public cards once they enter
  // a private or hidden zone (board → score/hand/forecast/achievements).
  _moveAndLog(card, moveFn, logFn) {
    const visibilityBefore = card.visibility.slice()
    const result = moveFn()
    const visibilityAfter = card.visibility.slice()
    card.visibility = visibilityBefore.slice()
    for (const viewer of visibilityAfter) {
      card.show(viewer)
    }
    logFn()
    card.visibility = visibilityAfter
    return result
  }

  // Used in two cases:
  //  1. Player melds a card onto an empty color stack.
  //  2. Player splays a color in a new direction.
  _maybeDrawCity(player) {
    if (!this.game.getExpansionList().includes('city')) {
      return
    }
    if (this.cards.byPlayer(player, 'hand').some(card => card.checkIsCity())) {
      return
    }

    this.draw(player, { exp: 'city' })
  }


}

module.exports = {
  UltimateActionManager,
}
