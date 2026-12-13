<template>
  <span class="dune-chip" :class="chipClass" @click.stop="onChipClick">
    <span class="chip-main">
      <span class="chip-header">
        <DuneFactionIcon v-if="faction"
                         :faction="faction"
                         size=".85em" />
        <DuneFactionIcon v-else-if="spaceIcon && isFaction(spaceIcon)"
                         :faction="spaceIcon"
                         size=".85em" />
        <DuneAgentIcon v-else-if="spaceIcon" :type="spaceIcon" size=".85em" />
        <span class="chip-name">{{ isJessica && jessicaFlipped && leader.flippedName ? leader.flippedName : name }}</span>
        <span class="chip-combat" v-if="boardSpace?.isCombatSpace" title="Combat">C</span>
        <span class="chip-detail" v-if="detail">{{ detail }}</span>
      </span>
      <span class="chip-subtitle" v-if="subtitleLines.length">
        <span v-for="(line, i) in subtitleLines"
              :key="i"
              :class="line.startsWith('·') ? 'sub-bullet' : 'sub-line'">{{ line }}</span>
      </span>
    </span>
  </span>

  <teleport to="body">
    <div v-if="showModal" class="dune-modal-backdrop" @click="showModal = false">
      <div class="dune-modal" :class="{ 'dune-modal-wide': isTessia }" @click.stop>
        <div class="modal-header" v-if="!card">
          <strong>{{ modalTitle }}</strong>
          <button class="modal-close" @click="showModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <template v-if="leader">
            <div v-for="(section, i) in leaderSections" :key="i" class="field">
              <span class="label">{{ section.label }}:</span>
              <div v-for="(line, li) in section.lines"
                   :key="li"
                   :class="line.startsWith('·') ? 'bullet' : ''">{{ line }}</div>
            </div>
            <div v-if="isFeyd" class="field">
              <span class="label">Training Track:</span>
              <DuneFeydTrack :current-position="feydPosition || 'start'" />
            </div>
            <div v-if="isTessia" class="field">
              <span class="label">Snoopers:</span>
              <DuneTessiaSnoopers :rewards="tessiaRewards"
                                  :claimed="tessiaClaimed"
                                  :tracks="tessiaTracks" />
            </div>
            <template v-if="leaderBackSections.length">
              <div class="flip-divider">
                <span>{{ jessicaFlipped ? 'Front Side (Lady Jessica)' : 'Back Side (Reverend Mother)' }}</span>
              </div>
              <div v-for="(section, i) in leaderBackSections" :key="'back-' + i" class="field back-side">
                <span class="label">{{ section.label }}:</span>
                <div v-for="(line, li) in section.lines"
                     :key="li"
                     :class="line.startsWith('·') ? 'bullet' : ''">{{ line }}</div>
              </div>
            </template>
          </template>
          <template v-else-if="boardSpace">
            <div class="field" v-if="boardSpace.cost">
              <span class="label">Cost:</span> {{ formatCost(boardSpace.cost) }}
            </div>
            <div class="field" v-if="boardSpace.influenceRequirement">
              <span class="label">Requires:</span>
              {{ boardSpace.influenceRequirement.faction }} {{ boardSpace.influenceRequirement.amount }}+
            </div>
            <div class="field" v-if="boardSpace.isCombatSpace">
              <span class="label">Combat space</span>
            </div>
            <div class="field" v-if="spaceEffectLines.length">
              <span class="label">Effects:</span>
              <div v-for="(line, i) in spaceEffectLines" :key="i" class="bullet">{{ line }}</div>
            </div>
          </template>
          <template v-else-if="card">
            <DuneCard :card="card" class="modal-card" />
          </template>
        </div>
      </div>
    </div>
  </teleport>
</template>


<script>
import DuneAgentIcon from './DuneAgentIcon.vue'
import DuneCard from './DuneCard.vue'
import DuneFactionIcon from './DuneFactionIcon.vue'
import DuneFeydTrack from './DuneFeydTrack.vue'
import DuneTessiaSnoopers from './DuneTessiaSnoopers.vue'
import { textLines, cardDetail, cardChipClass } from '../cardUtil.js'

const factionIds = new Set(['emperor', 'guild', 'bene-gesserit', 'fremen'])

const FEYD_NODE_LABELS = {
  start: 'Start',
  A: 'A: Pay 1 Solari → Trash',
  B: 'B: Spy',
  C: 'C: Trash',
  D: 'D: Trash',
  E: 'E: Spy',
  F: 'F: +2 Spice',
  finish: 'Finish: +1 Troop + Spy',
}

export default {
  name: 'DuneOptionChip',

  inheritAttrs: false,

  components: { DuneAgentIcon, DuneCard, DuneFactionIcon, DuneFeydTrack, DuneTessiaSnoopers },

  inject: {
    game: { default: null },
  },

  props: {
    name: { type: String, required: true },
    card: { type: Object, default: null },
    leader: { type: Object, default: null },
    boardSpace: { type: Object, default: null },
    faction: { type: String, default: null },
    subtitle: { type: String, default: null },
    detailText: { type: String, default: null },
    feydPosition: { type: String, default: null },
    jessicaFlipped: { type: Boolean, default: false },
    snoopers: { type: Object, default: null },
  },

  data() {
    return { showModal: false }
  },

  methods: {
    onChipClick() {
      if (this.card || this.leader || this.boardSpace) {
        this.showModal = true
      }
    },

    isFaction(icon) {
      return factionIds.has(icon)
    },

    formatCost(cost) {
      return Object.entries(cost).map(([r, a]) => `${a} ${r}`).join(', ')
    },

    describeEffect(effect) {
      const labels = {
        'troop': (e) => `+${e.amount} troop${e.amount > 1 ? 's' : ''}`,
        'draw': (e) => `draw ${e.amount} card${e.amount > 1 ? 's' : ''}`,
        'intrigue': (e) => `+${e.amount} intrigue`,
        'gain': (e) => `+${e.amount} ${e.resource}`,
        'spy': () => '+1 spy',
        'contract': () => '+1 contract',
        'spice-harvest': (e) => e.amount > 0 ? `harvest ${e.amount} spice` : null,
        'sandworm': (e) => `+${e.amount} sandworm${e.amount > 1 ? 's' : ''}`,
        'maker-hook': () => '+1 maker hook',
        'trash-card': () => 'trash a card',
        'steal-intrigue': () => 'steal intrigue (4+ cards)',
        'high-council': () => 'gain High Council seat (if already seated: +2 spice, +1 intrigue, +3 troops)',
        'sword-master': () => 'gain Swordmaster (3rd agent)',
        'recall-agent': () => 'recall an agent',
        'intrigue-trash-draw': () => 'trash intrigue → draw intrigue',
        'break-shield-wall': () => 'destroy Shield Wall',
        'influence-choice': (e) => `+${e.amount} influence (any faction)`,
        'reveal-persuasion': (e) => `+${e.amount} persuasion on reveal`,
      }
      const fn = labels[effect.type]
      return fn ? fn(effect) : effect.type
    },
  },

  computed: {
    isFeyd() {
      return this.leader?.name === 'Feyd-Rautha Harkonnen'
    },

    isTessia() {
      return this.leader?.name === 'Tessia Vernius'
    },

    isJessica() {
      return this.leader?.name === 'Lady Jessica'
    },

    modalTitle() {
      if (this.isJessica && this.jessicaFlipped && this.leader.flippedName) {
        return this.leader.flippedName
      }
      return this.name
    },

    subtitleLines() {
      const lines = this.subtitle
        ? this.subtitle.split('\n').map(l => l.trim()).filter(Boolean)
        : []
      if (this.isFeyd && this.feydPosition) {
        lines.push(`Training: ${FEYD_NODE_LABELS[this.feydPosition] || this.feydPosition}`)
      }
      lines.push(...this.tessiaRewardLines)
      return lines
    },

    tessiaRewardLines() {
      if (!this.isTessia || !this.tessiaRewards.length) {
        return []
      }
      return this.tessiaRewards.map((label, index) => {
        const mark = index < this.tessiaClaimed.length ? '* ' : ''
        return `${mark}${label}`
      })
    },

    tessiaRewards() {
      return this.leader?.snooperRewards || []
    },

    tessiaBoard() {
      if (!this.isTessia) {
        return null
      }
      if (this.snoopers) {
        return this.snoopers
      }
      const leaders = this.game?.state?.leaders || {}
      const owner = Object.keys(leaders).find(name => leaders[name]?.name === 'Tessia Vernius')
      return (owner && this.game.state.snoopers?.[owner]) || null
    },

    tessiaClaimed() {
      return this.tessiaBoard?.claimed || []
    },

    tessiaTracks() {
      if (this.tessiaBoard?.tracks) {
        return this.tessiaBoard.tracks
      }
      return ['emperor', 'guild', 'bene-gesserit', 'fremen']
    },

    spaceIcon() {
      return this.boardSpace?.icon || null
    },

    leaderSections() {
      if (!this.leader) {
        return []
      }
      const sections = []
      sections.push({ label: 'House', lines: [this.leader.house || 'None'] })
      const flipped = this.isJessica && this.jessicaFlipped
      const ability = flipped ? this.leader.flippedLeaderAbility : this.leader.leaderAbility
      const signet = flipped ? this.leader.flippedSignetRingAbility : this.leader.signetRingAbility
      if (!flipped && this.leader.startingEffect) {
        sections.push({ label: 'Starting', lines: textLines(this.leader.startingEffect) })
      }
      if (ability) {
        sections.push({ label: 'Ability', lines: textLines(ability) })
      }
      if (signet) {
        sections.push({ label: 'Signet Ring', lines: textLines(signet) })
      }
      return sections
    },

    leaderBackSections() {
      if (!this.isJessica || !this.leader.flippedLeaderAbility) {
        return []
      }
      const sections = []
      const flipped = this.jessicaFlipped
      const ability = flipped ? this.leader.leaderAbility : this.leader.flippedLeaderAbility
      const signet = flipped ? this.leader.signetRingAbility : this.leader.flippedSignetRingAbility
      if (ability) {
        sections.push({ label: 'Ability', lines: textLines(ability) })
      }
      if (signet) {
        sections.push({ label: 'Signet Ring', lines: textLines(signet) })
      }
      return sections
    },

    spaceEffectLines() {
      if (!this.boardSpace?.effects) {
        return []
      }
      const lines = []
      for (const effect of this.boardSpace.effects) {
        if (effect.type === 'choice') {
          effect.choices.forEach((choice, ci) => {
            const parts = choice.effects.map(e => this.describeEffect(e)).filter(Boolean)
            let line = parts.join(', ')
            if (choice.cost) {
              line = `pay ${this.formatCost(choice.cost)} → ${line}`
            }
            if (choice.requires) {
              line = `with ${choice.requires}: ${line}`
            }
            if (ci > 0) {
              lines.push('  OR')
            }
            lines.push(`· ${line}`)
          })
        }
        else {
          const desc = this.describeEffect(effect)
          if (desc) {
            lines.push(`· ${desc}`)
          }
        }
      }
      if (this.boardSpace.isMakerSpace) {
        lines.push('· + bonus spice')
      }
      return lines
    },

    chipClass() {
      if (this.faction) {
        return `chip-faction chip-faction-${this.faction}`
      }
      if (this.leader) {
        return 'chip-leader'
      }
      if (this.boardSpace) {
        return `chip-space-${this.boardSpace.icon}`
      }
      return cardChipClass(this.card)
    },

    detail() {
      if (this.detailText != null) {
        return this.detailText
      }
      if (this.faction || this.leader) {
        return ''
      }
      if (this.boardSpace) {
        const parts = []
        if (this.boardSpace.dynamicCost === 'sword-master') {
          parts.push('8/6 solari')
        }
        else if (this.boardSpace.cost) {
          parts.push(this.formatCost(this.boardSpace.cost))
        }
        if (this.boardSpace.influenceRequirement) {
          const req = this.boardSpace.influenceRequirement
          const labels = { emperor: 'Emp', guild: 'Guild', 'bene-gesserit': 'BG', fremen: 'Fremen' }
          parts.push(`${labels[req.faction] || req.faction} ${req.amount}+`)
        }
        return parts.join(' · ')
      }
      return cardDetail(this.card)
    },
  },
}
</script>


<style scoped>
.dune-chip {
  display: inline-flex;
  align-items: center;
  gap: .4em;
  padding: .15em .5em;
  border-radius: .25em;
  cursor: pointer;
  border: 1px solid #d4c8a8;
  background-color: #f5f0e8;
  transition: background-color .1s;
}

.dune-chip:hover {
  background-color: #e8dcc0;
}

.chip-faction {
  cursor: default;
}

.chip-faction:hover {
  background-color: #f5f0e8;
}

.chip-faction-emperor { border-color: #d03030; }
.chip-faction-guild { border-color: #e08828; }
.chip-faction-bene-gesserit { border-color: #8855cc; }
.chip-faction-fremen { border-color: #3088cc; }

.chip-main {
  display: flex;
  flex-direction: column;
}

.chip-header {
  display: flex;
  align-items: center;
  gap: .4em;
}

.chip-name {
  font-weight: 600;
  color: #2c2416;
}

.chip-detail {
  font-size: .85em;
  color: #8a7a68;
}

.chip-combat {
  display: inline-block;
  width: 1.2em;
  height: 1.2em;
  line-height: 1.2em;
  text-align: center;
  background-color: #c04040;
  color: white;
  border-radius: .15em;
  font-size: .7em;
  font-weight: bold;
}

.chip-subtitle {
  display: flex;
  flex-direction: column;
  font-size: .8em;
  color: #6a5a48;
  line-height: 1.3;
}

.sub-bullet {
  padding-left: .6em;
}

.sub-line {
}

.chip-leader {
  border-color: #6a3d8a;
  background-color: #f3eef8;
}
.chip-leader:hover { background-color: #e8ddf0; }

.chip-conflict { border-color: #c08888; background-color: #f5eef0; }
.chip-conflict:hover { background-color: #ecdce0; }
.chip-intrigue { border-color: #8b6914; background-color: #fdf8ee; }
.chip-intrigue:hover { background-color: #f5ecd8; }
.chip-intrigue-combat:not(.chip-intrigue-plot):not(.chip-intrigue-endgame) {
  border-color: #9a3b30;
  background-color: #f6d4c8;
}
.chip-intrigue-combat:not(.chip-intrigue-plot):not(.chip-intrigue-endgame):hover {
  background-color: #efc4b6;
}
.chip-intrigue-endgame:not(.chip-intrigue-plot):not(.chip-intrigue-combat) {
  border-color: #2c5a86;
  background-color: #dce7f4;
}
.chip-intrigue-endgame:not(.chip-intrigue-plot):not(.chip-intrigue-combat):hover {
  background-color: #c9daf0;
}
.chip-intrigue-plot.chip-intrigue-combat {
  border-color: transparent;
  background-image:
    linear-gradient(90deg, #fdf8ee 50%, #f6d4c8 50%),
    linear-gradient(90deg, #8b6914 50%, #9a3b30 50%);
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}
.chip-intrigue-plot.chip-intrigue-combat:hover {
  background-image:
    linear-gradient(90deg, #f5ecd8 50%, #efc4b6 50%),
    linear-gradient(90deg, #8b6914 50%, #9a3b30 50%);
}
.chip-intrigue-plot.chip-intrigue-endgame {
  border-color: transparent;
  background-image:
    linear-gradient(90deg, #fdf8ee 50%, #dce7f4 50%),
    linear-gradient(90deg, #8b6914 50%, #2c5a86 50%);
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}
.chip-intrigue-plot.chip-intrigue-endgame:hover {
  background-image:
    linear-gradient(90deg, #f5ecd8 50%, #c9daf0 50%),
    linear-gradient(90deg, #8b6914 50%, #2c5a86 50%);
}
.chip-intrigue-combat.chip-intrigue-endgame {
  border-color: transparent;
  background-image:
    linear-gradient(90deg, #f6d4c8 50%, #dce7f4 50%),
    linear-gradient(90deg, #9a3b30 50%, #2c5a86 50%);
  background-origin: padding-box, border-box;
  background-clip: padding-box, border-box;
}
.chip-intrigue-combat.chip-intrigue-endgame:hover {
  background-image:
    linear-gradient(90deg, #efc4b6 50%, #c9daf0 50%),
    linear-gradient(90deg, #9a3b30 50%, #2c5a86 50%);
}
.chip-contract { border-color: #c07020; background-color: #fef5ee; }
.chip-contract:hover { background-color: #f8e8d4; }
.chip-tech {
  border-color: #1f6f78;
  background-color: #e5f4f4;
  box-shadow: inset 3px 0 0 #1f6f78;
}
.chip-tech:hover { background-color: #d3ebeb; }
.chip-tech .chip-name { color: #134e56; }

.chip-space-purple { border-color: #6a3d8a; }
.chip-space-yellow { border-color: #b8860b; }
.chip-space-green { border-color: #3a7d3a; }
.chip-space-emperor { border-color: #8b2020; }
.chip-space-guild { border-color: #c07020; }
.chip-space-bene-gesserit { border-color: #5b3a8a; }
.chip-space-fremen { border-color: #2a6090; }

.dune-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, .4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.dune-modal {
  background: white;
  border-radius: .5em;
  min-width: 300px;
  max-width: 450px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, .3);
}

.dune-modal-wide {
  max-width: 32rem;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: .6em .8em;
  border-bottom: 1px solid #e8e0d0;
  font-size: 1.1em;
}

.modal-close {
  background: none;
  border: none;
  font-size: 1.4em;
  cursor: pointer;
  color: #8a7a68;
  line-height: 1;
}

.modal-body {
  padding: .6em .8em;
}

.modal-card {
  margin: 0;
  border: none;
  font-size: 1em;
}

.field {
  margin-bottom: .4em;
  line-height: 1.4;
}

.bullet {
  padding-left: 1em;
}

.label {
  font-weight: 600;
  color: #8b6914;
  margin-right: .3em;
}

.flip-divider {
  display: flex;
  align-items: center;
  gap: .5em;
  margin: .6em 0 .4em;
  color: #8a7a68;
  font-size: .8em;
  font-style: italic;
}

.flip-divider::before,
.flip-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: #d4c8a8;
}

.back-side .label {
  color: #8a7a68;
}

.back-side {
  opacity: .75;
}
</style>
