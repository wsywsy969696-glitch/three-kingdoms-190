/**
 * San11-inspired 3-round (up to 5 with overtime) officer duel state machine.
 * Supports 猛攻 (strike) / 防反 (counter) / 无双 (musou, requires >= 50 spirit).
 */
export function createDuelSession(allyOfficer, enemyOfficer, brothersPresent = false) {
  const allyMaxHp = Math.round(92 + allyOfficer.war * 0.55);
  const enemyMaxHp = Math.round(96 + enemyOfficer.war * 0.62);
  const trinityBonus = brothersPresent && enemyOfficer.id === 'luBu';

  const CHOICE_LABELS = {
    strike: '猛攻',
    counter: '防反',
    musou: '无双必杀',
  };

  const session = {
    ally: allyOfficer,
    enemy: enemyOfficer,
    allyHp: allyMaxHp,
    allyMaxHp,
    enemyHp: enemyMaxHp,
    enemyMaxHp,
    allySpirit: trinityBonus ? 48 : 30,
    enemySpirit: enemyOfficer.id === 'luBu' ? 40 : 28,
    round: 0,
    maxRounds: 5,
    status: 'active', // 'active' | 'allyWin' | 'enemyWin' | 'retreat'
    trinityBonus,
    lastResult: null,
    log: trinityBonus
      ? '关张齐至，触发「三英合势」：斗志与伤害 +15%！'
      : `${allyOfficer.name}（武${allyOfficer.war}）迎战 ${enemyOfficer.name}（武${enemyOfficer.war}）！`,

    setAllyOfficer(nextOfficer) {
      if (this.round > 0 || this.status !== 'active') return;
      this.ally = nextOfficer;
      this.allyMaxHp = Math.round(92 + nextOfficer.war * 0.55);
      this.allyHp = this.allyMaxHp;
      this.log = `改派 ${nextOfficer.name}（武${nextOfficer.war} · ${nextOfficer.skillName}）出战！`;
    },

    pickEnemyChoice() {
      const canMusou = this.enemySpirit >= 50;
      const r = Math.random();
      if (canMusou && (this.enemy.id === 'luBu' ? r < 0.58 : r < 0.36)) return 'musou';
      if (this.enemy.id === 'huaXiong') return r < 0.68 ? 'strike' : 'counter';
      return r < 0.55 ? 'strike' : 'counter';
    },

    playRound(rawChoice) {
      if (this.status !== 'active') return null;
      let allyChoice = rawChoice;
      if (allyChoice === 'musou' && this.allySpirit < 50) allyChoice = 'strike';
      const enemyChoice = this.pickEnemyChoice();
      this.round += 1;

      const warDiff = this.ally.war - this.enemy.war;
      const baseScale = this.trinityBonus ? 1.15 : 1.0;
      let allyDmg = 0;
      let enemyDmg = 0;
      let critText = null;
      let summary = '';

      const aBase = Math.max(14, Math.round((24 + warDiff * 0.65) * baseScale));
      const eBase = Math.max(14, Math.round(24 - warDiff * 0.52));

      if (allyChoice === 'musou') {
        this.allySpirit = Math.max(0, this.allySpirit - 50);
        if (enemyChoice === 'musou') {
          this.enemySpirit = Math.max(0, this.enemySpirit - 50);
          allyDmg = Math.round(aBase * 1.45);
          enemyDmg = Math.round(eBase * 1.38);
          critText = '双雄无双 · 针锋相对！';
          summary = `双方同施无双，各自重创对方（我伤${allyDmg} / 敌伤${enemyDmg}）！`;
        } else if (enemyChoice === 'counter') {
          allyDmg = Math.round(aBase * 1.95);
          enemyDmg = Math.round(eBase * 0.3);
          critText = `${this.ally.name} · 破防无双！`;
          summary = `${this.ally.name}的无双必杀强破${this.enemy.name}防反，造成${allyDmg}巨伤！`;
        } else {
          allyDmg = Math.round(aBase * 1.72);
          enemyDmg = Math.round(eBase * 0.85);
          critText = `${this.ally.name} · ${this.ally.skillName}无双！`;
          summary = `无双横扫命中，重创敌将 ${allyDmg}！`;
        }
      } else if (enemyChoice === 'musou') {
        this.enemySpirit = Math.max(0, this.enemySpirit - 50);
        if (allyChoice === 'counter') {
          allyDmg = Math.round(aBase * 0.45);
          enemyDmg = Math.round(eBase * 1.55);
          this.allySpirit = Math.min(100, this.allySpirit + 25);
          critText = `${this.enemy.name} · ${this.enemy.skillName}爆发！`;
          summary = `${this.enemy.name}无双强破防反，我军受创 ${enemyDmg}！`;
        } else {
          allyDmg = Math.round(aBase * 0.9);
          enemyDmg = Math.round(eBase * 1.45);
          critText = `${this.enemy.name} · 无双压制！`;
          summary = `硬撼敌将无双，双方互损（我伤${allyDmg} / 敌伤${enemyDmg}）！`;
        }
      } else if (allyChoice === 'strike' && enemyChoice === 'counter') {
        allyDmg = Math.round(aBase * 0.6);
        enemyDmg = Math.round(eBase * 1.15);
        this.enemySpirit = Math.min(100, this.enemySpirit + 30);
        this.allySpirit = Math.min(100, this.allySpirit + 12);
        summary = `${this.enemy.name}防守反击奏效（敌反${enemyDmg} / 我击${allyDmg}）。`;
      } else if (allyChoice === 'counter' && enemyChoice === 'strike') {
        allyDmg = Math.round(aBase * 1.32);
        enemyDmg = Math.round(eBase * 0.35);
        this.allySpirit = Math.min(100, this.allySpirit + 35);
        this.enemySpirit = Math.min(100, this.enemySpirit + 8);
        critText = '看破 · 反戈一击！';
        summary = `${this.ally.name}看破猛攻反击 ${allyDmg}，斗志大涨 +35！`;
      } else if (allyChoice === 'counter' && enemyChoice === 'counter') {
        allyDmg = Math.round(aBase * 0.35);
        enemyDmg = Math.round(eBase * 0.3);
        this.allySpirit = Math.min(100, this.allySpirit + 32);
        this.enemySpirit = Math.min(100, this.enemySpirit + 24);
        summary = '双方凝神蓄势对峙，各自斗志攀升！';
      } else {
        // strike vs strike — officer trait bonus shines!
        const allyCrit =
          (this.ally.id === 'guanYu' && this.enemy.war < 97) ||
          (this.ally.id === 'zhangFei' && Math.random() < 0.55) ||
          Math.random() < 0.25;
        allyDmg = Math.round(aBase * (allyCrit ? 1.48 : 1.05));
        enemyDmg = Math.round(eBase * 0.96);
        this.allySpirit = Math.min(100, this.allySpirit + (allyCrit ? 26 : 18));
        this.enemySpirit = Math.min(100, this.enemySpirit + 18);
        if (allyCrit) critText = `${this.ally.name} · ${this.ally.skillName}暴击！`;
        summary = `刀戟交锋！${this.ally.name}造成${allyDmg}伤害，受创${enemyDmg}。`;
      }

      this.enemyHp = Math.max(0, this.enemyHp - allyDmg);
      this.allyHp = Math.max(0, this.allyHp - enemyDmg);

      if (this.enemyHp <= 0) {
        this.status = 'allyWin';
      } else if (this.allyHp <= 0) {
        this.status = 'enemyWin';
      } else if (this.round >= this.maxRounds) {
        this.status = this.allyHp >= this.enemyHp ? 'allyWin' : 'enemyWin';
        summary += this.status === 'allyWin' ? ' 回合届满，我军占优取胜！' : ' 回合届满，遗憾败阵。';
      }

      this.log = summary;
      this.lastResult = {
        round: this.round,
        allyChoice,
        allyChoiceLabel: CHOICE_LABELS[allyChoice],
        enemyChoice,
        enemyChoiceLabel: CHOICE_LABELS[enemyChoice],
        allyDmg,
        enemyDmg,
        critText,
        summary,
        status: this.status,
      };
      return this.lastResult;
    },

    retreat() {
      this.status = 'retreat';
      this.log = '鸣金收兵，重整旗鼓再战！';
    },
  };

  return session;
}
