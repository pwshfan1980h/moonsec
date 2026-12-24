import { padInput } from '../systems/Controls';
import { pal, type PaletteName } from '../render/palette';
import { icon as uiIcon, label as uiLabel } from '../ui/kit/draw';
import type { IconName } from '../ui/icons';
import type { Role } from '../ui/theme';
import Phaser from 'phaser';
import { Player, HARROW_BODY } from '../entities/Player';
import { SurfaceMission } from '../systems/SurfaceMission';
import { DroneSpawner } from '../systems/DroneSpawner';
import { AudioSystem } from '../systems/AudioSystem';
import { MusicSystem, musicIntensityForWave } from '../systems/MusicSystem';
import { RadioSystem } from '../systems/RadioSystem';
import { STREAK_REACTIONS } from '../data/radioScript';
import { PlayerHud } from '../ui/PlayerHud';
import { MovingPlatform } from '../entities/MovingPlatform';
import { PPCRound } from '../entities/PPCRound';
import { GAME_W, GAME_H, WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y } from '../constants';
import { buildMap } from '../data/levelData';
import { LEVEL_CONFIGS, NODE_GRAPH, spawnPoint } from '../data/levelConfigs';
import type { LevelConfig } from '../data/levelConfigs';
import { DebugLog } from '../systems/DebugLog';
import { PickupSystem } from '../systems/PickupSystem';
import type { PickupType } from '../systems/PickupSystem';
import { CollisionRegistry } from '../collisions/CollisionRegistry';
import { EnvironmentalLife } from '../systems/EnvironmentalLife';
import { dressLevel } from '../world/dressing';
import { Backdrop } from '../world/backdrop';
import { drawTradeLaneArt, makeFreightLiftTexture } from '../systems/TradeLaneArt';
import { FlightNavigation } from '../systems/FlightNavigation';
import { devParams } from '../dev/devParams';
import { markDevReady } from '../dev/ready';
import { HostileCombat } from '../collisions/HostileCombat';
import { installPipeline, graphics, type CameraPipeline } from '../render/RenderPipeline';
import { VPX, cameraZoom, type GraphicsSettings } from '../render/GraphicsSettings';
import { TerrainProbe } from '../fx/terrain';
import { TRITON, EXIT, shapeIce } from '../data/triton';
import { Fleet } from '../systems/Fleet';
import { Atmosphere } from '../fx/Atmosphere';
import { atmosphereFor } from '../fx/atmosphereRecipes';
import { Storm } from '../world/Storm';
import { Relief } from '../level/Relief';
import { Sequence } from '../systems/Sequence';
import { Breach } from '../systems/Breach';
import { hangar, iceField } from '../world/expedition';
import { AiWorld } from '../ai/AiWorld';
import { Blasts, type BlastSize } from '../fx/Blasts';
import type { BlastTone } from '../fx/fireball';
import { Destructibles } from '../world/Destructibles';
import { Structures } from '../world/Structures';
import { planCover, planFloors } from '../world/structurePlan';
import { scatterProps } from '../world/scatter';
import { FoeMarks } from '../ui/FoeMarks';

const CAMERA_FEET_OFFSET = 80;

const CAMERA_LERP = 0.2;
const MAX_BURSTS = 4;
const HITSTOP_MS = 55;

export class GameScene extends Phaser.Scene {
  player!: Player;
  breach?: Breach;
  sequence = new Sequence(this);
  get route() {
    return this.breach?.route ?? this.spawner?.tower?.route;
  }
  fleet!: Fleet;
  get quickPlay() {
    return this.expedition && !this.completedNodes.includes(0);
  }
  get expedition() {
    return this.currentNode === TRITON;
  }
  private zoomTarget = 1;
  private bursts: { x: number; y: number; start: number; strength: number; life: number; radius: number }[] = [];
  lightBurst(x: number, y: number, strength = 1, life = 180, radius = 210): void {
    this.bursts.push({ x, y, start: this.time.now, strength, life, radius });
    if (this.bursts.length > MAX_BURSTS) this.bursts.shift();
  }

  private lightWorld(): void {
    const filter = this.worldPipeline?.retro;
    if (!filter) return;
    const cam = this.cameras.main,
      p = this.player;
    const screen = (x: number, y: number, r: number, power: number) => [
      (x - cam.worldView.x) * cam.zoom,
      cam.height - (y - cam.worldView.y) * cam.zoom,
      r * cam.zoom,
      power,
    ];
    filter.lamp = screen(
      p.x + p.facing * (p.onFoot ? 34 : 62),
      p.y - (p.onFoot ? 42 : 105),
      p.onFoot ? 150 : 224,
      p.jetting ? 1 : 0.64,
    );
    let closest = Infinity;
    let target: Phaser.Physics.Arcade.Body | undefined;
    for (const group of [this.drones, this.tanks]) {
      for (const enemy of group.getChildren()) {
        const body = enemy.body as Phaser.Physics.Arcade.Body;
        if (!enemy.active || !body?.enable) continue;
        const distance = body.center.distanceSq(p);
        if (distance < closest) {
          closest = distance;
          target = body;
        }
      }
    }
    filter.threat = target
      ? screen(target.center.x - 18, target.center.y - 44, Math.max(120, target.width * 2), 0.58)
      : [0, 0, 0, 0];
    filter.flash = this.storm.flash;
    const now = this.time.now;
    this.bursts = this.bursts.filter((b) => now - b.start < b.life);
    filter.bursts.fill(0);
    this.bursts.forEach((b, i) => {
      const fade = 1 - (now - b.start) / b.life;
      filter.bursts.set(screen(b.x, b.y, b.radius, fade * b.strength), i * 4);
    });
    filter.shocks.fill(0);
    this.blasts.shocks().forEach((k, i) => {
      filter.shocks.set(screen(k.x, k.y, k.radius, k.strength), i * 4);
    });
  }
  playerBullets!: Phaser.Physics.Arcade.Group;
  droneBullets!: Phaser.Physics.Arcade.Group;
  missiles!: Phaser.Physics.Arcade.Group;
  drones!: Phaser.Physics.Arcade.Group;
  tanks!: Phaser.Physics.Arcade.Group;
  pickups!: Phaser.Physics.Arcade.Group;
  bossProjectiles!: Phaser.Physics.Arcade.Group;
  ppcRounds!: Phaser.Physics.Arcade.Group;
  movingPlatforms!: Phaser.Physics.Arcade.Group;
  debugLog?: DebugLog;
  audio!: AudioSystem;
  hostileCombat!: HostileCombat;
  private music: MusicSystem | null = null;
  radio!: RadioSystem;
  private playerHud?: PlayerHud;
  score = 0;
  private platformTiles: number[][] = [];
  platformData: { x: number; y: number; w: number }[] = [];
  private isGameOver = false;
  private killStreak = 0;
  private prevHp = 0;

  ground!: Phaser.Physics.Arcade.StaticGroup;
  groundLayer?: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer;
  private spawner?: DroneSpawner;
  surfaceMission?: SurfaceMission;
  flightNavigation?: FlightNavigation;

  ai?: AiWorld;
  private worldPipeline?: CameraPipeline;
  private camFollow = { x: 0, y: 0 };
  private pickupSystem?: PickupSystem;
  private gameEventUnsubs: Array<() => void> = [];
  private backdrop?: Backdrop;
  private storm!: Storm;
  air?: Atmosphere;
  terrain!: TerrainProbe;
  relief?: Relief;
  blasts!: Blasts;
  destructibles!: Destructibles;
  structures!: Structures;
  private marks!: FoeMarks;
  readonly collisions = new CollisionRegistry(this);

  currentNode: number = 0;
  completedNodes: number[] = [];
  private activeConfig!: LevelConfig;
  private levelGroundY = GROUND_Y;

  constructor() {
    super({ key: 'Game' });
  }

  init(data: { totalScore?: number; level?: number; completedNodes?: number[] }): void {
    if (data.totalScore !== undefined) this.registry.set('totalScore', data.totalScore);
    if (data.level !== undefined) this.registry.set('currentLevel', data.level);
    this.currentNode = data.level ?? 0;
    this.completedNodes = data.completedNodes ?? [];
  }

  getDefaultNextNode(): number {
    const nexts = NODE_GRAPH[this.currentNode]?.nextNodes ?? [];
    return nexts.find((n) => !this.completedNodes.includes(n)) ?? this.currentNode;
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);

    this.isGameOver = false;
    this.killStreak = 0;
    this.prevHp = 0;
    this.gameEventUnsubs = [];
    this.bursts = [];
    this.backdrop = undefined;
    this.sequence = new Sequence(this);
    this.groundLayer = undefined;
    this.debugLog?.destroy();
    this.debugLog = undefined;
    this.score = (this.registry.get('totalScore') as number) ?? 0;

    const nodeIdx = this.currentNode;
    this.activeConfig = LEVEL_CONFIGS[nodeIdx] ?? LEVEL_CONFIGS[0];
    this.levelGroundY = this.activeConfig.template.hasGround
      ? this.activeConfig.template.groundRow * 32
      : GAME_H + 200;

    this.music?.destroy();
    this.music = MusicSystem.forTheme(this.sound, this.activeConfig.musicTheme);

    this.audio?.destroy();
    this.audio = new AudioSystem(this, this.activeConfig.musicTheme);
    this.radio = new RadioSystem(this, this.audio, (on) => {
      this.music?.setDucked(on);
      this.audio.setAmbienceLevel(on ? 0.5 : 1);
    });

    const bpg = this.add.graphics();
    bpg.fillStyle(pal('hostile1'), 0.9);
    bpg.fillCircle(16, 16, 16);
    bpg.fillStyle(pal('amber1'), 0.6);
    bpg.fillCircle(16, 16, 9);
    bpg.generateTexture('boss-projectile', 32, 32);
    bpg.destroy();

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT + 200);

    if (!this.textures.exists('moving-platform')) {
      const mpg = this.add.graphics();
      mpg.fillStyle(pal('cold2'), 1);
      mpg.fillRect(0, 0, 128, 16);
      mpg.lineStyle(2, pal('cyan1'), 1);
      mpg.strokeRect(0, 0, 128, 16);
      mpg.fillStyle(pal('cyan1'), 0.4);
      mpg.fillRect(4, 4, 120, 4);
      mpg.generateTexture('moving-platform', 128, 16);
      mpg.destroy();
    }

    if (nodeIdx === 1) makeFreightLiftTexture(this);

    if (this.expedition) hangar(this, EXIT);
    else this.backdrop = new Backdrop(this, nodeIdx);
    this.storm = new Storm(this);

    this.ground = this.physics.add.staticGroup();
    const mapSeed = devParams().seed ?? (Math.random() * 0xffffffff) | 0;
    const mapTiles = buildMap(this.activeConfig.template, mapSeed);
    if (this.expedition) shapeIce(mapTiles, this.activeConfig.template);
    const cover = planCover(nodeIdx, this.activeConfig.template, [
      { x: spawnPoint(this.activeConfig, GROUND_Y).x, r: 300 },
      ...this.towerSpots().map((x) => ({ x, r: 170 })),
      ...this.activeConfig.movingPlatforms.map((m) => ({ x: m.x, r: 170 })),
    ]);
    for (const b of cover)
      for (let r = 0; r < b.h; r++) mapTiles[b.row + r][b.col] = this.activeConfig.template.tileK.FILL_B;
    this.terrain = new TerrainProbe(mapTiles, this.activeConfig.template.tileK.EMPTY);
    this.flightNavigation = new FlightNavigation(mapTiles);
    this.ai = new AiWorld(this.terrain, this.flightNavigation);
    this.makeTilemapGround(mapTiles, this.activeConfig.tilesetKey);

    const tmpl = this.activeConfig.template;
    this.relief = tmpl.hasGround ? new Relief(this) : undefined;
    this.blasts = new Blasts(this);
    this.destructibles = new Destructibles(this);
    this.structures = new Structures(this, mapTiles);
    for (const b of cover) this.structures.add(b);
    if (this.expedition) iceField(this);
    else if (tmpl.map) {
      dressLevel(
        this,
        tmpl.map,
        tmpl.dressing ?? [],
        (name, image) => this.destructibles.adopt(name, image),
        (col, row, image) => this.structures.container(col, row, image),
      );
    } else {
      if (nodeIdx === 1) drawTradeLaneArt(this, tmpl);
      new EnvironmentalLife(this, this.activeConfig).create();
    }

    this.playerBullets = this.physics.add.group({
      defaultKey: 'bullet-rapid',
      maxSize: 120,
      runChildUpdate: false,
      allowGravity: false,
    });

    this.droneBullets = this.physics.add.group({
      defaultKey: 'bullet-drone',
      maxSize: 60,
      runChildUpdate: false,
      allowGravity: false,
    });

    this.missiles = this.physics.add.group({
      defaultKey: 'bullet-missile',
      maxSize: 6,
      runChildUpdate: false,
      allowGravity: false,
    });

    this.drones = this.physics.add.group({ runChildUpdate: true });

    this.tanks = this.physics.add.group({ runChildUpdate: true });

    this.pickups = this.physics.add.group({
      maxSize: 24,
      runChildUpdate: false,
      allowGravity: true,
    });
    this.pickupSystem = new PickupSystem(this);

    this.bossProjectiles = this.physics.add.group({
      defaultKey: 'boss-projectile',
      maxSize: 10,
      runChildUpdate: false,
      allowGravity: false,
    });

    this.ppcRounds = this.physics.add.group({
      runChildUpdate: false,
      allowGravity: false,
    });

    const spawn = spawnPoint(this.activeConfig, GROUND_Y);
    this.player = new Player(this, spawn.x, spawn.y);
    this.add.existing(this.player);
    this.physics.add.existing(this.player);
    this.fleet = new Fleet(this);
    for (const b of planFloors(nodeIdx, tmpl, this.fleet.parked)) this.structures.add(b);
    this.scatter(
      spawn.x,
      cover.map((b) => (b.col + 0.5) * 32),
    );
    this.marks = new FoeMarks(this);
    this.playerHud = new PlayerHud(this, this.player);

    const pb = this.player.body as Phaser.Physics.Arcade.Body;
    pb.setSize(HARROW_BODY.w, HARROW_BODY.h, true);
    pb.setCollideWorldBounds(true);
    pb.setMaxVelocityX(1200);

    this.collisions.registerCore();
    this.hostileCombat = new HostileCombat(this);
    this.pickupSystem.registerCollectionOverlap();

    this.cameras.main.setBounds(0, -(GAME_H - 120), WORLD_WIDTH, WORLD_HEIGHT + GAME_H);
    this.worldPipeline = installPipeline(this, this.cameras.main, 'world');
    this.applyGraphics(graphics());
    this.air = new Atmosphere(
      this,
      atmosphereFor(nodeIdx),
      this.terrain,
      this.levelGroundY,
      tmpl.hasCeiling ? tmpl.ceilingRow * 32 : null,
      graphics(),
      this.worldPipeline,
    );
    this.snapCameraTo(this.player.x, this.player.y, 1);

    const onGraphics = (s: GraphicsSettings) => this.applyGraphics(s);
    this.game.events.on('graphicsChanged', onGraphics);
    this.gameEventUnsubs.push(() => this.game.events.off('graphicsChanged', onGraphics));

    this.movingPlatforms = this.physics.add.group({ runChildUpdate: true });
    if (this.activeConfig.movingPlatforms.length > 0) {
      this.spawnMovingPlatforms();
      this.collisions.registerMovingPlatforms();
    }

    const cfg = this.activeConfig;
    const startAtBoss = devParams().boss;
    if (this.expedition) this.breach = new Breach(this);
    if (this.currentNode !== 0 && !this.expedition)
      this.spawner = new DroneSpawner(this, cfg.waveCount, cfg.bossType, cfg.enemyMix, startAtBoss);
    this.music?.start(0.5);
    this.audio.startAmbience(cfg.musicTheme);

    if (this.currentNode !== 0 && !this.expedition)
      this.time.delayedCall(1200, () => this.radio.say(cfg.introLine, { priority: 'critical' }));

    const onWaveStart = (wave: number) => {
      if (this.expedition) {
        if (wave === 3) {
          this.music?.setBossMode();
          this.audio.play('boss-alarm');
        } else {
          this.audio.playWaveStinger();
          this.music?.setIntensity(0.8);
        }
        return;
      }
      if (this.currentNode === 0) {
        if (wave > 3) {
          this.music?.setBossMode();
          this.audio.play('boss-alarm');
        } else {
          this.audio.playWaveStinger();
          this.music?.setIntensity(musicIntensityForWave(wave, 3));
        }
        return;
      }
      if (wave > cfg.waveCount) {
        this.music?.setBossMode();
        this.audio.play('boss-alarm');
        this.radio.say(cfg.bossWarning, { priority: 'critical' });
      } else {
        this.audio.playWaveStinger();
        this.music?.setIntensity(musicIntensityForWave(wave, cfg.waveCount));
        this.radio.say(cfg.radioLines[(wave - 1) % cfg.radioLines.length]);
      }
    };
    this.events.on('waveStart', onWaveStart);
    this.gameEventUnsubs.push(() => this.events.off('waveStart', onWaveStart));

    const onEncounterCleared = () => this.music?.setIntensity(0);
    this.events.on('encounterCleared', onEncounterCleared);
    this.gameEventUnsubs.push(() => this.events.off('encounterCleared', onEncounterCleared));

    let armorWarned = false;
    const onArmor = (hp: number, maxHp: number) => {
      if (hp > 0 && hp <= maxHp * 0.25 && !armorWarned) {
        armorWarned = true;
        this.radio.say('sys-armor-low', { priority: 'critical' });
      } else if (hp > maxHp * 0.5) armorWarned = false;
    };
    this.events.on('healthChange', onArmor);
    this.gameEventUnsubs.push(() => this.events.off('healthChange', onArmor));
    const onPilotAction = (action: string) => {
      if (action === 'repair') this.radio.say('sys-nanites', { priority: 'chatter' });
    };
    this.events.on('pilotAction', onPilotAction);
    this.gameEventUnsubs.push(() => this.events.off('pilotAction', onPilotAction));

    const STREAK_MILESTONES = [3, 5, 10, 20];
    const STREAK_BONUSES = [50, 100, 150, 200];

    const onShotHit = () => this.audio.confirm(false);
    this.events.on('shotHit', onShotHit);
    this.gameEventUnsubs.push(() => this.events.off('shotHit', onShotHit));

    const onDroneKilled = (x: number, y: number) => {
      this.audio.confirm(true);
      this.spawnPickup(x, y, 'score');
      if (this.player.siphon) this.player.heal(8);

      this.killStreak++;
      const milestoneIdx = STREAK_MILESTONES.indexOf(this.killStreak);
      if (milestoneIdx !== -1) {
        const bonus = STREAK_BONUSES[milestoneIdx];
        this.score += bonus;
        this.events.emit('scoreChange', this.score);
        this.events.emit('killStreak', this.killStreak, bonus);
        this.audio.playStreakChime(this.killStreak);
        this.radio.say(STREAK_REACTIONS[Math.min(milestoneIdx, STREAK_REACTIONS.length - 1)], {
          priority: 'chatter',
        });
      }

      const roll = Math.random();
      if (roll < 0.15) {
        this.spawnPickup(x, y, 'health');
      } else if (roll < 0.3) {
        this.spawnPickup(x, y, 'fuel');
      } else if (roll < 0.58) {
        this.spawnPickup(x, y, 'ammo');
      }
    };
    this.events.on('droneKilled', onDroneKilled);
    this.gameEventUnsubs.push(() => this.events.off('droneKilled', onDroneKilled));

    const switched = () => {
      this.prevHp = 0;
    };
    this.events.on('controlChanged', switched);
    this.gameEventUnsubs.push(() => this.events.off('controlChanged', switched));
    const onHealthChange = (hp: number) => {
      if (hp < this.prevHp) {
        this.killStreak = 0;
      }
      this.prevHp = hp;
    };
    this.events.on('healthChange', onHealthChange);
    this.gameEventUnsubs.push(() => this.events.off('healthChange', onHealthChange));

    const onGameOver = () => {
      this.isGameOver = true;
      this.music?.playSting('defeat');
      this.radio.say('react-death', { priority: 'critical' });
    };
    this.events.on('gameOver', onGameOver);
    this.gameEventUnsubs.push(() => this.events.off('gameOver', onGameOver));

    const onBossKilled = () => {
      this.score += 1000;
      this.events.emit('scoreChange', this.score);
    };
    this.events.on('bossKilled', onBossKilled);
    this.gameEventUnsubs.push(() => this.events.off('bossKilled', onBossKilled));

    const onLevelComplete = () => {
      this.music?.playSting('victory');
      if (!this.expedition) this.radio.say(cfg.winLine, { priority: 'critical' });
    };
    this.events.on('levelComplete', onLevelComplete);
    this.gameEventUnsubs.push(() => this.events.off('levelComplete', onLevelComplete));

    if (this.currentNode === 0) {
      const requested = devParams().encounter ?? 0;
      const startAtEncounter =
        requested >= 1 && requested <= 3 && Number.isInteger(requested) ? requested - 1 : undefined;
      this.surfaceMission = new SurfaceMission(this, startAtBoss, startAtEncounter);
    }

    this.events.emit('healthChange', this.player.hp, this.player.maxHp);
    this.events.emit('missileCooldown', 0);
    this.events.emit('turretCooldown', 1);
    this.events.emit('jetpackFuel', 1, 1);
    this.events.emit('rapidAmmoChange', this.player.rapidAmmo, this.player.rapidAmmoMax);
    this.events.emit('scoreChange', this.score);

    markDevReady(this);
  }

  private applyGraphics(s: GraphicsSettings): void {
    this.zoomTarget = cameraZoom(s);
    this.cameras.main.setZoom(this.worldZoom());
    this.worldPipeline?.apply(s);
    this.air?.applySettings(s);
  }

  get levelTemplate() {
    return this.activeConfig.template;
  }

  private worldZoom(): number {
    if (this.player.onFoot) return (this.player.pilot.focusing ? 3.35 : 2.85) + (this.zoomTarget - 1) * 0.6;
    if (this.expedition) return 1.55 + (this.zoomTarget - 1) * 0.65;
    return Math.max(1.15, this.zoomTarget);
  }

  private snapCameraTo(x: number, y: number, t: number): void {
    const cam = this.cameras.main;
    const zoom = this.worldZoom();
    cam.setZoom(Math.abs(cam.zoom - zoom) < 0.002 ? zoom : cam.zoom + (zoom - cam.zoom) * t * 0.56);
    const ptr = padInput.cursor;
    const lead = ptr.x > 0 ? Phaser.Math.Clamp((ptr.x - cam.width / 2) * 0.22, -172, 172) / cam.zoom : 0;
    const ahead = x + lead + Phaser.Math.Clamp(this.player.velocity.x * 0.18, -60, 60);
    const targetX = this.surfaceMission?.cameraTargetX(ahead, cam.width, cam.zoom) ?? ahead;
    const tx = targetX - cam.width * 0.5;
    const ty = y - (this.player.onFoot ? 66 : this.breach ? 138 : CAMERA_FEET_OFFSET) - cam.height * 0.5;
    this.camFollow.x += (tx - this.camFollow.x) * t;
    this.camFollow.y += (ty - this.camFollow.y) * t;
    cam.setScroll(Math.round(this.camFollow.x / VPX) * VPX, Math.round(this.camFollow.y / VPX) * VPX);
  }

  update(time: number, delta: number): void {
    padInput.aim(this);
    this.player.tickPresentation(delta);
    this.blasts.update(delta);
    this.marks.update();
    this.audio.mechanism?.spin(this.player.onFoot || this.isGameOver ? 0 : this.player.rig.spin);
    if (this.isGameOver) return;
    this.ai?.update(Math.min(delta, 50) / 1000);
    this.player.releasePush();
    this.player.update(time, delta);
    this.player.applyPush();
    const k = delta / (1000 / 60);
    this.snapCameraTo(this.player.x, this.player.y, 1 - Math.pow(1 - CAMERA_LERP, k));
    this.playerHud?.update();
    this.breach?.update();
    this.spawner?.update(time, delta);
    this.surfaceMission?.update(time, delta);
    this.destructibles.update(delta);
    this.structures.update(delta);

    this.ppcRounds.getChildren().forEach((go) => {
      const r = go as PPCRound;
      if (r.active) r.tick(delta);
    });
    this.cullBullets();
    this.pickupSystem?.updateMagnet();
    this.storm.update(delta);
    this.air?.update(delta);
    const camera = this.cameras.main;
    this.backdrop?.update(camera.clampX(camera.scrollX));
    this.lightWorld();
  }

  shutdown(): void {
    for (const unsub of this.gameEventUnsubs.splice(0)) unsub();
    this.surfaceMission?.destroy();
    this.surfaceMission = undefined;
    this.spawner?.destroy();
    this.spawner = undefined;
    this.breach = undefined;
    this.air?.destroy();
    this.air = undefined;
    this.radio?.destroy();
    this.music?.destroy();
    this.music = null;
    this.audio?.destroy();
    this.playerHud?.destroy();
    this.playerHud = undefined;
    this.debugLog?.destroy();
    this.debugLog = undefined;
  }

  public triggerGameOver(): void {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.events.emit('gameOver');
  }

  public isGameOverActive(): boolean {
    return this.isGameOver;
  }

  public getPlayerPos(): { x: number; y: number } {
    return this.player.getAimPoint();
  }

  public getApproxGroundY(): number {
    return this.levelGroundY;
  }

  floorBelow(x: number, y: number): number | null {
    const tile = this.terrain.surfaceBelow(x, y);
    const contour = this.relief?.height(x);
    if (contour === undefined) return tile;
    return tile === null || tile > contour - 40 ? contour : tile;
  }

  terrainChanged(): void {
    this.ai?.refresh();
    this.flightNavigation?.refresh();
    this.mapPlatforms();
  }

  private towerSpots(): number[] {
    if (this.currentNode === 4) return [1264, 2560];
    if (this.expedition) return [650, 768, 1320, 1664, 3616];
    return this.activeConfig.template.fixedPlatforms.slice(1, 3).map((p) => (p.col + p.width / 2) * 32);
  }

  private scatter(spawnX: number, cover: readonly number[]): void {
    const world = this.currentNode;
    const avoid = [
      { x: spawnX, r: 210 },
      ...this.fleet.parked.map((p) => ({ x: p.x, r: 80 })),
      ...this.towerSpots().map((x) => ({ x, r: 150 })),
      ...cover.map((x) => ({ x, r: 60 })),
    ];
    const spans = (this.ai?.ground.spans ?? [])
      .filter((s) => s.c1 - s.c0 > 6)
      .map((s) => ({ x0: s.c0 * 32, x1: (s.c1 + 1) * 32, y: s.y }));
    const floor = (x: number, y: number) => {
      const contour = this.relief?.height(x);
      return contour !== undefined && Math.abs(contour - y) < 100 ? contour : y;
    };
    for (const p of scatterProps(world, spans, floor, avoid)) this.destructibles.place(p.prop, p.x, p.y, p.flip);
  }

  heavyBlast(near: number, huge: boolean): void {
    if (near < 0.3) return;
    this.music?.dip(huge ? 0.35 : 0.55);
    if (this.physics.world.timeScale !== 1) return;
    this.physics.world.timeScale = 5;
    this.time.delayedCall(huge ? HITSTOP_MS * 1.6 : HITSTOP_MS, () => {
      this.physics.world.timeScale = 1;
    });
  }

  splash(x: number, y: number, radius: number, damage: number, primary?: Phaser.GameObjects.GameObject): void {
    for (const go of [...this.drones.getChildren(), ...this.tanks.getChildren()]) {
      const obj = go as Phaser.GameObjects.Sprite & { takeDamage?: (n: number) => void };
      if (obj === primary || !obj.active || typeof obj.takeDamage !== 'function') continue;
      if (Math.hypot(obj.x - x, obj.y - y) > radius) continue;
      obj.takeDamage(damage);
      this.spawnFloatingText(obj.x, obj.y - 16, `-${damage}`, 'warn');
    }
  }

  private spawnMovingPlatforms(): void {
    for (const spec of this.activeConfig.movingPlatforms) {
      const mp = new MovingPlatform(
        this,
        spec.x,
        spec.y,
        spec.width,
        spec.travel,
        spec.speed,
        spec.startForward ?? true,
        spec.axis,
      );
      this.add.existing(mp);
      this.movingPlatforms.add(mp, true);
    }
  }

  spawnFloatingText(
    x: number,
    y: number,
    text: string,
    role: Role = 'ink',
    opts?: { icon?: IconName; big?: boolean; rise?: number; duration?: number },
  ): void {
    const rise = opts?.rise ?? 30;
    const duration = opts?.duration ?? 600;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const t = text
      ? uiLabel(this, 0, 0, text, opts?.big ? 'body' : 'small', role).setOrigin(opts?.icon ? 0 : 0.5, 1)
      : undefined;
    if (opts?.icon) {
      const g = uiIcon(this, 0, -8, opts.icon, 2, role);
      parts.push(g);
      if (t) t.setX(16);
    }
    if (t) parts.push(t);
    const w = (t?.width ?? 0) + (opts?.icon ? 16 : 0);
    const c = this.add.container(Math.round(x - (opts?.icon ? w / 2 : 0)), Math.round(y), parts).setDepth(25);
    this.tweens.add({ targets: c, y: y - rise, alpha: 0, duration, onComplete: () => c.destroy() });
  }

  spawnSurgeGhost(player: Player): void {
    player.rigView.spawnGhost('cyan2', 0.45, 260);
  }

  spawnSurgeTrail(player: Player, dir: 1 | -1, durationMs: number): void {
    const back = dir > 0 ? 180 : 0;
    const emitter = this.add
      .particles(player.x, player.y - 28, 'flare', {
        speed: { min: 90, max: 230 },
        angle: { min: back - 28, max: back + 28 },
        scale: { start: 1.1, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint: [pal('cyan2'), pal('cyan3'), pal('cyan3'), pal('cyan1')],
        lifespan: { min: 220, max: 420 },
        frequency: 14,
        blendMode: 'ADD',
      })
      .setDepth(player.depth - 1);
    emitter.startFollow(player, 0, -28);

    this.time.delayedCall(durationMs, () => emitter.stop());
    this.time.delayedCall(durationMs + 500, () => emitter.destroy());
  }

  spawnSurgeShockwave(x: number, y: number, dir: 1 | -1, radius: number, damage: number): void {
    const hit = new Set<Phaser.GameObjects.GameObject>();
    const damageOne = (obj: Phaser.GameObjects.GameObject): void => {
      if (hit.has(obj)) return;
      const s = obj as Phaser.GameObjects.Sprite & { takeDamage?: (n: number) => void; active?: boolean };
      if (!s.active) return;
      const dx = (s as unknown as { x: number }).x - x;
      const dy = (s as unknown as { y: number }).y - y;
      if (dx * dx + dy * dy > radius * radius) return;

      if (Math.abs(dx) > 12 && Math.sign(dx) !== dir) return;
      if (typeof s.takeDamage !== 'function') return;
      hit.add(obj);
      s.takeDamage(damage);
      const sx = (s as unknown as { x: number }).x;
      const sy = (s as unknown as { y: number }).y;
      this.spawnFloatingText(sx, sy - 20, `-${damage}`, 'accent');
    };
    this.drones.getChildren().forEach(damageOne);
    this.tanks.getChildren().forEach(damageOne);

    const ring = this.add.graphics().setDepth(22);
    const startR = 18;
    const endR = radius;
    const state = { r: startR, a: 1 };
    const startAngle = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    const endAngle = dir > 0 ? Math.PI / 2 : (3 * Math.PI) / 2;
    this.tweens.add({
      targets: state,
      r: endR,
      a: 0,
      duration: 320,
      ease: 'Cubic.Out',
      onUpdate: () => {
        ring.clear();
        ring.lineStyle(3, pal('cyan2'), state.a);
        ring.beginPath();
        ring.arc(x, y, state.r, startAngle, endAngle, false);
        ring.strokePath();

        ring.lineStyle(1, pal('cyan3'), state.a * 0.6);
        ring.beginPath();
        ring.arc(x, y, state.r - 3, startAngle, endAngle, false);
        ring.strokePath();
      },
      onComplete: () => ring.destroy(),
    });

    const baseAngle = dir > 0 ? 0 : 180;
    const emitter = this.add
      .particles(x, y, 'flare', {
        speed: { min: 180, max: 360 },
        angle: { min: baseAngle - 30, max: baseAngle + 30 },
        scale: { start: 1.6, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [pal('cyan2'), pal('cyan3'), pal('cyan3'), pal('cyan1')],
        lifespan: { min: 180, max: 320 },
        emitting: false,
        blendMode: 'ADD',
      })
      .setDepth(21);
    emitter.explode(10);
    this.time.delayedCall(400, () => emitter.destroy());

    this.blasts.spray(x, y, 10, 520, dir > 0 ? 0 : Math.PI, 1.1, 'ion');
    this.blasts.shake(80, 0.004);
  }

  spawnPickup(x: number, y: number, type: PickupType): void {
    this.pickupSystem?.spawn(x, y, type);
  }

  spawnMissileBlast(
    x: number,
    y: number,
    opts?: { primary?: Phaser.GameObjects.GameObject; splashRadius?: number; splashDamage?: number },
  ): void {
    const radius = opts?.splashRadius ?? 110;
    const splashDamage = opts?.splashDamage ?? 1;
    this.spawnExplosion(x, y, 'l');
    this.splash(x, y, radius, splashDamage, opts?.primary);
    this.destructibles.blast(x, y, radius, 4);
  }

  spawnExplosion(x: number, y: number, size: BlastSize = 'm', tone: BlastTone = 'fire'): void {
    this.blasts.spawn(x, y, size, tone);
  }

  spawnBulletImpact(x: number, y: number, type: 'enemy' | 'geometry'): void {
    this.blasts.impact(x, y, type);
    if (type === 'enemy') this.events.emit('shotHit');
  }

  spawnEnemyChunks(x: number, y: number, colour: PaletteName = 'hull6', count = 3): void {
    this.blasts.debris.burst(x, y, count, [colour, 'hull4', 'hull1'], 150 + count * 6);
  }

  private makeTilemapGround(mapData: number[][], tilesetKey = 'industrial-tileset'): void {
    const map = this.make.tilemap({
      data: mapData,
      tileWidth: 32,
      tileHeight: 32,
    });

    const tileset = map.addTilesetImage(tilesetKey, tilesetKey);
    if (!tileset) {
      console.warn(`[GameScene] tileset "${tilesetKey}" not found — ground tilemap skipped`);
      return;
    }

    this.groundLayer = map.createLayer(0, tileset, 0, 0) ?? undefined;
    if (!this.groundLayer) return;

    this.groundLayer.setCollisionByExclusion([-1]);
    this.groundLayer.setDepth(4);

    this.platformTiles = mapData;
    this.mapPlatforms();
  }

  private mapPlatforms(): void {
    const mapData = this.platformTiles;
    this.platformData = [];
    const groundRow = this.activeConfig.template.groundRow;
    for (let r = 0; r < groundRow; r++) {
      let c = 0;
      while (c < mapData[r].length) {
        if (mapData[r][c] === -1) {
          c++;
          continue;
        }
        const startC = c;
        while (c < mapData[r].length && mapData[r][c] !== -1) c++;
        const runLen = c - startC;
        if (runLen >= 2) {
          const x = (startC + runLen / 2) * 32;
          const y = r * 32;
          const w = runLen * 32;
          this.platformData.push({ x, y, w });
        }
      }
    }
  }

  private cullBullets(): void {
    const cam = this.cameras.main;
    const minX = cam.scrollX - 100;
    const maxX = cam.scrollX + GAME_W + 100;
    const minY = cam.scrollY - 100;
    const maxY = cam.scrollY + GAME_H + 100;

    const cull = (group: Phaser.Physics.Arcade.Group) => {
      group.getChildren().forEach((go) => {
        const obj = go as Phaser.Physics.Arcade.Image;
        if (!obj.active) return;
        if (obj.x < minX || obj.x > maxX || obj.y > maxY || obj.y < minY) {
          obj.setActive(false).setVisible(false);
          if (obj.body) (obj.body as Phaser.Physics.Arcade.Body).enable = false;
        }
      });
    };

    cull(this.playerBullets);
    cull(this.droneBullets);
  }
}
