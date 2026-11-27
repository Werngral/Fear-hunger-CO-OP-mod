//=============================================================================
// CoopMod.js — сетевой кооператив для Fear & Hunger и Fear & Hunger 2: Termina
//=============================================================================
/*:
 * @plugindesc v0.3.0 Кооператив (F&H 1 и Termina): общий мир (хост главный), свои персонажи и инвентарь, совместные бои.
 * @author CoopMod contributors
 * @license MIT
 *
 * @param Port
 * @desc Порт по умолчанию
 * @default 7777
 *
 * @help
 * F8 — окно кооператива (создать сервер / подключиться / статус).
 *      Также пункт «Кооператив» в главном меню.
 * F6 — партия: передать управление персонажем другому игроку.
 * F7 — передать предмет другому игроку.
 *
 * Хост запускает сервер (F8 → «Создать сервер»), затем начинает или
 * загружает игру. Друг подключается по IP хоста из Radmin VPN.
 * Сохраняет только хост; инвентарь друга хранится в сохранении хоста.
 *
 * В Termina каждый игрок может создать своего героя с предысторией:
 * гость проходит свой пролог отдельно и присоединяется к миру хоста.
 *
 * Лог: www/coop_log.txt
 */

(function() {
    'use strict';

    var net = require('net');
    var os = require('os');
    var fs = require('fs');
    var path = require('path');

    var PROTOCOL = 3;
    var VERSION = '0.3.0';
    var params = PluginManager.parameters('CoopMod');
    var DEFAULT_PORT = Number(params.Port || 7777);

    // Everything that depends on the game's content lives in a profile; the
    // right one is picked from the game title once the database is loaded.
    var PROFILES = {
        fh1: {
            id: 'fh1',
            name: 'Fear & Hunger',
            startSwitch: 79,
            startActors: [1, 3, 4, 5],
            selectSwitch: { 1: 246, 3: 242, 4: 243, 5: 244, 6: 245, 9: 375, 11: 380 },
            extraSelectSwitches: [],
            killedSwitch: { 1: 274, 3: 275, 4: 276, 5: 277, 6: 278 },
            // Per-player switches: "who am I", HUD, intro, menus, own torch,
            // triggers of local autorun/parallel common events.
            localSwitches: [1, 2, 3, 5, 6, 7, 8, 52, 200, 201, 202, 213, 214, 242, 243, 244,
                245, 246, 295, 296, 297, 298, 299, 300, 371, 375, 380, 410, 814, 816, 2957,
                3151, 3350],
            // Per-player variables: random rolls, coordinates, HUD values, scratch.
            localVariables: [
                1, 4, 7, 8, 9, 13, 14, 15, 16, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30,
                31, 32, 34, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54,
                55, 56, 57, 61, 68, 69, 72, 73, 74, 75, 76, 78, 82, 83, 84, 85, 86, 92,
                93, 94, 95, 96, 97, 98, 99, 100, 102, 103, 104, 105, 106, 137, 158, 159,
                160, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179,
                180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193,
                194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 207, 208, 209, 210,
                212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225,
                226, 227, 252, 255, 256, 257, 258, 259, 260, 279, 284, 285, 286, 287,
                288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 301, 302,
                315, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 350,
                351, 352, 353, 354, 357, 358, 359, 361, 362, 363, 364, 368, 369, 370,
                371, 372, 373, 378, 379, 380, 381, 382, 383, 388, 389, 392, 393, 394,
                395, 398, 399, 400, 401, 402, 403, 406
            ],
            // Parallel common events that drive world state; host only.
            hostOnlyCommonEvents: [53, 82, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133,
                134, 135, 136, 137, 148, 213, 231]
        },
        termina: {
            id: 'termina',
            name: 'Fear & Hunger 2: Termina',
            startSwitch: 79,
            startActors: [1, 3, 4, 5, 6, 13, 14, 15],
            selectSwitch: { 1: 246, 3: 242, 4: 243, 5: 244, 6: 2401, 13: 2403, 14: 2404,
                15: 2402, 9: 375, 11: 380 },
            extraSelectSwitches: [245, 2405, 2406, 2407, 2408, 2409, 2410],
            killedSwitch: { 1: 274, 3: 275, 4: 276, 5: 277, 6: 278, 13: 4467, 14: 4469, 15: 4471 },
            // KILLED, BODY and "X1" (the NPC version is dead) per playable character.
            deathSwitches: { 1: [274, 281, 3485], 3: [275, 282, 3552, 3568], 4: [276, 283, 2815],
                5: [277, 284, 2637], 6: [278, 285, 3774], 13: [4467, 4466, 2676],
                14: [4469, 4468, 3433], 15: [4471, 4470, 2695] },
            // NPC "waiting somewhere" flags; cleared when a player takes the character.
            npcWait: {
                1: { sw: [2241, 3707, 3699, 3702], vr: [] },
                3: { sw: [3665, 2916, 3656], vr: [586, 587, 2458, 2465] },
                4: { sw: [3418, 3573], vr: [] },
                5: { sw: [2650, 2654], vr: [] },
                6: { sw: [4008, 4005], vr: [] },
                13: { sw: [3441], vr: [] },
                14: { sw: [3608, 3603], vr: [] },
                15: { sw: [3432], vr: [2301] }
            },
            // CE that sacrifices a chosen party member (var 411) and the one that wipes
            // the party when the "main character" dies at the end of a battle turn.
            sacrificeCommonEvent: 529,
            sacrificeVariable: 411,
            mainDeadCommonEvent: 500,
            // HUD pictures (ammo, stamina, run meter) belong to each player.
            localPictures: [10, 11, 12, 13, 18, 19],
            // "WakeUP!" ends the prologue on the train; the shared world starts there.
            readySwitch: 103,
            // Co-op new game: every player creates a character and plays their own
            // prologue, then joins the host's world on the train (map 14).
            newGame: {
                selectMap: 155,
                selectEvent: 1,
                chooseVar: 1422,
                chooseActors: [0, 1, 3, 4, 5, 6, 15, 13, 14],   // var 1422 -> actor
                facePicBase: 22,                                 // face picture = base + var 1422
                introMaps: [155, 19, 17, 18, 8],
                handoffMap: 14,
                soulSwitch: { 1: 494, 3: 495, 4: 496, 5: 497, 6: 500, 13: 499, 14: 498, 15: 493 },
                genderSwitch: { 1: 239, 3: 240, 4: 239, 5: 240, 6: 239, 13: 239, 14: 240, 15: 240 },
                joinResetSwitches: [202, 410],
                keepHostStates: [209, 210],                       // difficulty is the host's
                // World flags a guest's backstory may set; merged into the host world.
                mergeSwitches: [420, 731, 732, 733, 2781, 1225, 1246, 1421, 1424, 1425, 1426,
                    1233, 1541, 1543, 1545, 1547, 1549, 1551, 3237, 1185, 1187, 1952, 1954,
                    1966, 1968, 1972, 2012, 2014, 2079, 2766, 4501, 1235, 1239, 1422, 2002,
                    2006, 4513, 1950, 1944, 1946, 1948],
                mergeVars: { 261: 'max', 262: 'max', 263: 'max', 264: 'max', 265: 'max',
                    266: 'max', 180: 'set', 1861: 'set', 1866: 'set', 1870: 'set', 1425: 'set',
                    1976: 'set', 2481: 'set', 2482: 'set' }
            },
            // Per-player: "who am I", HUD, facing, stamina/run meter, readied gun,
            // radio static, En Garde cooldown, wound movement limits, menus, intro.
            localSwitches: [1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 41, 52, 200, 201, 202, 213,
                214, 239, 240, 242, 243, 244, 245, 246, 295, 296, 297, 298, 299, 300, 371, 375, 380,
                410, 493, 494, 495, 496, 497, 498, 499, 500, 814, 815, 816, 1956, 2081, 2082, 2243, 2244, 2252, 2253, 2254, 2401,
                2402, 2403, 2404, 2405, 2406, 2407, 2408, 2409, 2410, 2857, 2885, 3399,
                4180, 4820],
            localVariables: [
                1, 4, 5, 7, 8, 9, 13, 14, 15, 16, 20, 21, 26, 27, 30, 31, 32, 34, 39, 40,
                41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 59, 61,
                62, 65, 68, 69, 72, 73, 74, 75, 76, 78, 80, 82, 83, 92, 93, 94, 95, 96,
                97, 99, 100, 102, 103, 104, 106, 120, 137, 158, 159, 160, 168, 169, 172,
                174, 175, 179, 207, 208, 209, 252, 255, 256, 257, 258, 259, 260, 301,
                315, 321, 322, 335, 336, 353, 355, 358, 359, 381, 383, 386, 389, 390,
                391, 397, 398, 399, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410,
                411, 412, 425, 439, 606, 630, 631, 632, 633, 693, 697, 897, 970, 1070,
                1287, 1422, 1456, 1461, 1478, 1700, 1805, 1817, 1831, 2004, 2058, 2059,
                2060, 2064, 2100, 2189, 2199, 2380, 2454, 2463, 2500, 2604, 2605, 2606,
                2607, 2613, 2614, 2619, 2645, 2668, 2689, 2692, 2714, 2715, 2716, 2729,
                2730, 2754, 2783, 2797, 2802
            ],
            hostOnlyCommonEvents: [53, 82, 83, 94, 124, 125, 126, 127, 128, 129, 130, 131,
                132, 133, 134, 135, 136, 137, 148, 213, 223, 388, 390, 426, 428, 430, 432,
                434, 436]
        }
    };

    var profile = null;

    function G() {
        if (!profile && window.$dataSystem) {
            var p = /termina/i.test($dataSystem.gameTitle) ? PROFILES.termina : PROFILES.fh1;
            var death = p.deathSwitches;
            if (!death) {
                death = {};
                Object.keys(p.killedSwitch).forEach(function(id) { death[id] = [p.killedSwitch[id]]; });
            }
            profile = Object.assign({}, p, {
                deathSwitches: death,
                npcWait: p.npcWait || {},
                localSwitches: new Set(p.localSwitches),
                localVariables: new Set(p.localVariables),
                hostOnlyCommonEvents: new Set(p.hostOnlyCommonEvents)
            });
        }
        return profile || PROFILES.fh1;
    }

    // Battler fields that are purely visual / transient.
    var BATTLER_SKIP_KEYS = new Set(['_actions', '_actionInputIndex', '_result',
        '_animations', '_damagePopup', '_effectType', '_motionType', '_weaponImageId',
        '_motionRefresh', '_selected', '_actionState', '_lastBattleSkill',
        '_lastMenuSkill', '_lastCommandSymbol', '_spriteSelected']);

    //=========================================================================
    // Coop core
    //=========================================================================

    var Coop = window.Coop = {
        role: null,            // null | 'host' | 'guest'
        myId: null,
        ready: false,          // guest: world loaded
        players: [],           // [{id, name, actorId}] host first
        peers: new Map(),      // id -> Game_CoopPeer
        peersVersion: 0,
        owners: {},            // actorId -> playerId
        myActorId: 0,
        inbox: [],
        outState: null,
        applyingRemote: false,
        loading: false,
        ctx: null,
        battle: null,
        pendingBattle: null,
        battleReqs: {},
        reqCounter: 0,
        early: [],
        rng: null,
        spectating: false,
        specTarget: null,
        actorCache: {},
        partyCache: '',
        invCache: '',
        eventCache: {},
        eventCacheMap: 0,
        lastPos: '',
        frame: 0,
        deferred: [],
        parkedMessage: null,
        hiddenIdleFrames: 0,
        hotkey: null,
        // shared cutscenes: dir = scene I direct, follow = scene I watch
        cs: { seq: 0, dir: null, out: [], follow: null, queue: [], known: {}, camReturn: 0 }
    };

    //-------------------------------------------------------------------------
    // Logging
    //-------------------------------------------------------------------------

    var logPath = null;
    Coop.log = function() {
        var text = Array.prototype.slice.call(arguments).map(function(a) {
            return typeof a === 'string' ? a : JSON.stringify(a);
        }).join(' ');
        console.log('[Coop] ' + text);
        try {
            if (!logPath) {
                logPath = path.join(path.dirname(StorageManager.localFileDirectoryPath()), 'coop_log.txt');
            }
            fs.appendFileSync(logPath, new Date().toISOString() + ' ' + text + '\n');
        } catch (e) {}
    };

    //-------------------------------------------------------------------------
    // Queries
    //-------------------------------------------------------------------------

    Coop.connected = function() {
        if (Coop.role === 'host') return Coop.host.links.some(function(l) { return l.joined; });
        return Coop.role === 'guest' && Coop.ready;
    };

    Coop.isPlayerOnline = function(id) {
        return Coop.players.some(function(p) { return p.id === id; });
    };

    Coop.playerName = function(id) {
        var p = Coop.players.find(function(q) { return q.id === id; });
        return p ? p.name : id;
    };

    Coop.ownerOf = function(actorId) {
        var o = Coop.owners[actorId];
        return o && Coop.isPlayerOnline(o) ? o : 'host';
    };

    Coop.inputOwner = function(actorId) {
        var o = Coop.ownerOf(actorId);
        if (Coop.battle && Coop.battle.participants.indexOf(o) < 0) return 'host';
        return o;
    };

    Coop.isMine = function(actorId) {
        return Coop.ownerOf(actorId) === Coop.myId;
    };

    Coop.myMembers = function() {
        return $gameParty.battleMembers().filter(function(a) { return Coop.isMine(a.actorId()); });
    };

    Coop.hasAliveCharacter = function(playerId) {
        return $gameParty.members().some(function(a) {
            return Coop.ownerOf(a.actorId()) === playerId && a.isAlive();
        });
    };

    Coop.someoneElseAlive = function() {
        return Coop.players.some(function(p) {
            return p.id !== Coop.myId && Coop.hasAliveCharacter(p.id);
        });
    };

    Coop.sceneState = function() {
        var s = SceneManager._scene;
        if (s instanceof Scene_Battle) return 'battle';
        if (s instanceof Scene_Map) return 'map';
        if (s instanceof Scene_MenuBase) return 'menu';
        return 'title';
    };

    //-------------------------------------------------------------------------
    // Messaging
    //-------------------------------------------------------------------------

    function Link(socket, onClose) {
        this.socket = socket;
        this.buffer = '';
        this.id = null;
        this.name = '';
        this.joined = false;
        socket.setEncoding('utf8');
        socket.setNoDelay(true);
        socket.on('data', function(data) {
            this.buffer += data;
            var i;
            while ((i = this.buffer.indexOf('\n')) >= 0) {
                var line = this.buffer.slice(0, i);
                this.buffer = this.buffer.slice(i + 1);
                if (!line) continue;
                try {
                    Coop.inbox.push([this, JSON.parse(line)]);
                } catch (e) {
                    Coop.log('bad message', e.message);
                }
            }
        }.bind(this));
        socket.on('error', function(e) { Coop.log('socket error', e.message); });
        socket.on('close', function() { onClose(this); }.bind(this));
    }

    Link.prototype.send = function(msg) {
        if (!this.socket.destroyed) this.socket.write(JSON.stringify(msg) + '\n');
    };

    Coop.send = function(msg) {
        if (Coop.role === 'host') Coop.host.broadcast(msg, null);
        else if (Coop.role === 'guest' && Coop.guest.link) Coop.guest.link.send(msg);
    };

    Coop.processInbox = function() {
        var batch = Coop.inbox;
        Coop.inbox = [];
        for (var i = 0; i < batch.length; i++) {
            var link = batch[i][0], msg = batch[i][1];
            try {
                if (Coop.role === 'host') Coop.host.handle(link, msg);
                else if (Coop.role === 'guest') Coop.guest.handle(msg);
            } catch (e) {
                Coop.log('handler error', msg.t, e.stack || e.message);
            }
        }
    };

    //=========================================================================
    // Host
    //=========================================================================

    Coop.host = {
        server: null,
        links: [],
        pendingJoins: [],
        worldReset: false,
        claims: {},            // actorId -> playerId, characters taken during creation

        start: function(port, name, callback) {
            if (Coop.role) return callback('Уже запущено');
            var server = net.createServer(function(socket) {
                var link = new Link(socket, Coop.host.onClose);
                Coop.host.links.push(link);
                Coop.log('incoming connection', socket.remoteAddress);
            });
            server.on('error', function(e) {
                Coop.log('server error', e.message);
                callback(e.message);
            });
            server.listen(port, function() {
                Coop.role = 'host';
                Coop.myId = 'host';
                Coop.hostName = name || 'Хост';
                Coop.players = [{ id: 'host', name: Coop.hostName, actorId: 0 }];
                Coop.host.server = server;
                if ($gameSystem) Coop.owners = Coop.host.data()._coopOwners;
                Coop.log('server listening on', port);
                callback(null);
            });
        },

        stop: function() {
            this.links.forEach(function(l) { l.socket.destroy(); });
            this.links = [];
            if (this.server) this.server.close();
            this.server = null;
            Coop.resetSession();
        },

        broadcast: function(msg, except) {
            this.links.forEach(function(l) {
                if (l !== except && l.joined) l.send(msg);
            });
        },

        linkById: function(id) {
            return this.links.find(function(l) { return l.id === id; });
        },

        onClose: function(link) {
            var h = Coop.host;
            h.links = h.links.filter(function(l) { return l !== link; });
            h.pendingJoins = h.pendingJoins.filter(function(l) { return l !== link; });
            if (!link.id) return;
            h.releaseClaims(link.id);
            Coop.log('player left', link.id);
            Coop.players = Coop.players.filter(function(p) { return p.id !== link.id; });
            Coop.removePeer(link.id);
            h.broadcastPlayers();
            Coop.ui.toast(link.name + ' отключился');
            if (Coop.battle) Coop.battleRemoveParticipant(link.id);
            Coop.reorderParty();
        },

        isWorldReady: function() {
            var ng = G().newGame;
            if (!(SceneManager._scene instanceof Scene_Map) || SceneManager.isSceneChanging() ||
                    !$gameSwitches || $gameParty.inBattle() || $gamePlayer.isTransferring()) return false;
            if (!ng) return $gameSwitches.value(G().startSwitch);
            return Coop.gameActive && $gameSwitches.value(G().readySwitch) &&
                ng.introMaps.indexOf($gameMap.mapId()) < 0;
        },

        // The host is somewhere between "New game" and waking up on the train.
        inIntro: function() {
            return !!G().newGame && Coop.gameActive && SceneManager._scene instanceof Scene_Map &&
                !!$gameSwitches && !$gameSwitches.value(G().readySwitch);
        },

        hostChosenActor: function() {
            var ng = G().newGame;
            if ($gameMap.mapId() === ng.selectMap && !$gameSelfSwitches.value([ng.selectMap, ng.selectEvent, 'A'])) {
                return 0;    // still choosing; CE38 turns Levi on by default meanwhile
            }
            return Coop.hostMainActor();
        },

        // Characters a player may not create: { actorId: who has it }.
        lockedActors: function(forId) {
            var locks = {};
            Object.keys(this.claims).forEach(function(id) {
                if (this.claims[id] !== forId) locks[id] = Coop.playerName(this.claims[id]);
            }, this);
            if (!$gameSwitches) return locks;
            var h = this.inIntro() ? this.hostChosenActor() : Coop.hostMainActor();
            if (h) locks[h] = Coop.hostName;
            if (!this.inIntro()) {
                Object.keys(Coop.owners).forEach(function(id) {
                    var o = Coop.owners[id];
                    if (o !== forId && o !== 'host' && Coop.isPlayerOnline(o)) locks[id] = Coop.playerName(o);
                });
                $gameParty._actors.forEach(function(id) {
                    var o = Coop.owners[id];
                    if (!locks[id] && (!o || o === 'host' || !Coop.isPlayerOnline(o))) locks[id] = 'в партии хоста';
                });
                G().startActors.forEach(function(id) {
                    var dead = G().deathSwitches[id] || [];
                    if (dead.some(function(sw) { return $gameSwitches.value(sw); })) locks[id] = 'мёртв';
                });
            }
            return locks;
        },

        releaseClaims: function(playerId) {
            var changed = false;
            Object.keys(this.claims).forEach(function(id) {
                if (this.claims[id] === playerId) { delete this.claims[id]; changed = true; }
            }, this);
            if (changed) this.broadcastLocks();
        },

        broadcastLocks: function() {
            if (SceneManager._scene instanceof Scene_Map) Coop.refreshLockTints();
            this.links.forEach(function(l) {
                if (l.id && !l.joined && (l.stage === 'intro' || l.stage === 'handoff')) {
                    l.send({ t: 'locks', locks: this.lockedActors(l.id) });
                }
            }, this);
        },

        sendNewGame: function(link, restart) {
            link.stage = 'intro';
            link.claimActor = 0;
            link.charData = null;
            link.send({ t: 'newgame', locks: this.lockedActors(link.id), restart: !!restart });
            Coop.log('newgame sent to', link.id);
        },

        onClaim: function(link, m) {
            var id = m.actorId;
            if (link.stage !== 'intro' || G().startActors.indexOf(id) < 0 || this.lockedActors(link.id)[id]) {
                var who = this.lockedActors(link.id)[id];
                return link.send({ t: 'claimDeny', actorId: id, reason: who ? 'Занято: ' + who : 'Нельзя выбрать' });
            }
            this.releaseClaims(link.id);
            this.claims[id] = link.id;
            link.claimActor = id;
            link.send({ t: 'claimOk', actorId: id });
            this.broadcastLocks();
        },

        onCharReady: function(link, m) {
            if (link.stage !== 'intro' || m.actorId !== link.claimActor) {
                link.stage = 'wait';
                link.charData = null;
                this.releaseClaims(link.id);
                if (this.isWorldReady()) {
                    return link.send({ t: 'pick', actors: this.availableActors(link.id), canCreate: true,
                        error: 'Персонаж не подтверждён хостом' });
                }
                return this.sendNewGame(link, true);
            }
            link.charData = m;
            link.stage = 'handoff';
            Coop.log('character ready from', link.id, 'actor', m.actorId);
            if (!this.isWorldReady()) link.send({ t: 'wait', reason: 'Персонаж готов. Ждём, пока хост проснётся в поезде...' });
        },

        // Puts a guest's freshly created character into the host's world.
        adoptCharacter: function(link) {
            var d = link.charData, id = d.actorId, ng = G().newGame;
            if (this.lockedActors(link.id)[id]) {
                link.stage = 'wait';
                link.charData = null;
                return link.send({ t: 'pick', actors: this.availableActors(link.id), canCreate: true,
                    error: 'Этот персонаж уже занят в мире хоста' });
            }
            var actor = $gameActors.actor(id);
            var keep = ng.keepHostStates.filter(function(s) { return actor.isStateAffected(s); });
            actorKeys(actor).forEach(function(k) {
                if (typeof d.actor[k] === 'string') actor[k] = JsonEx.parse(d.actor[k]);
            });
            ng.keepHostStates.forEach(function(s) { actor.eraseState(s); });
            keep.forEach(function(s) { actor.addState(s); });
            actor.refresh();
            Coop.clearNpcWaitFlags(id);
            Coop.owners[id] = link.id;
            if ($gameParty._actors.indexOf(id) < 0) $gameParty.addActor(id);
            var pd = this.data()._coopPlayers[link.id] || (this.data()._coopPlayers[link.id] = {});
            pd.actorId = id;
            pd.inv = d.inv;
            this.mergeIntroWorld(d);
            Coop.pollActors(true);
            Coop.pollParty();
            Coop.flushOutgoing();
            delete this.claims[id];
            link.claimActor = 0;
            link.charData = null;
            link.stage = 'joined';
            this.welcome(link, id);
        },

        mergeIntroWorld: function(d) {
            var ng = G().newGame;
            (d.sw || []).forEach(function(s) {
                if (ng.mergeSwitches.indexOf(s) >= 0) {
                    if (!$gameSwitches.value(s)) $gameSwitches.setValue(s, true);
                } else {
                    Coop.log('intro switch not merged', s);
                }
            });
            (d.vr || []).forEach(function(e) {
                var mode = ng.mergeVars[e[0]], cur = $gameVariables.value(e[0]);
                if (mode === 'max') { if (e[1] > cur) $gameVariables.setValue(e[0], e[1]); }
                else if (mode === 'set') { if (e[1] !== cur) $gameVariables.setValue(e[0], e[1]); }
                else Coop.log('intro variable not merged', e[0], e[1]);
            });
        },

        data: function() {
            $gameSystem._coopPlayers = $gameSystem._coopPlayers || {};
            $gameSystem._coopOwners = $gameSystem._coopOwners || {};
            return $gameSystem;
        },

        broadcastPlayers: function() {
            Coop.players.forEach(function(p) { if (p.id === 'host') p.actorId = Coop.hostMainActor(); });
            Coop.lastHostMain = Coop.hostMainActor();
            this.broadcast({ t: 'players', players: Coop.players }, null);
            if ($gameMap) $gameMap.requestRefresh();
        },

        broadcastOwners: function() {
            this.data()._coopOwners = Coop.owners;
            this.broadcast({ t: 'owners', owners: Coop.owners }, null);
            Coop.reorderParty();
        },

        availableActors: function(forId) {
            return G().startActors.filter(function(id) {
                var actor = $gameActors.actor(id);
                if (!actor) return false;
                var dead = G().deathSwitches[id] || [];
                if (dead.some(function(sw) { return $gameSwitches.value(sw); })) return false;
                if (id === Coop.hostMainActor()) return false;
                var owner = Coop.owners[id];
                if (owner && owner !== 'host' && owner !== forId && Coop.isPlayerOnline(owner)) return false;
                if ($gameParty._actors.indexOf(id) >= 0 && actor.isDead()) return false;
                return true;
            }).map(function(id) {
                return { id: id, name: $gameActors.actor(id).name() };
            });
        },

        handle: function(link, m) {
            switch (m.t) {
            case 'hello': return this.onHello(link, m);
            case 'pick': return this.onPick(link, m);
            case 'spectate': return link.id ? this.welcome(link, 0) : null;
            case 'claim': return link.id ? this.onClaim(link, m) : null;
            case 'charReady': return link.id ? this.onCharReady(link, m) : null;
            case 'introAbort':
                if (!link.id || link.joined) return;
                this.releaseClaims(link.id);
                link.stage = 'wait';
                link.charData = null;
                if (!this.inIntro() && this.pendingJoins.indexOf(link) < 0) this.pendingJoins.push(link);
                return;
            case 'wantIntro':
                if (link.id && !link.joined && G().newGame) this.sendNewGame(link, false);
                return;
            }
            if (!link.joined) return;
            switch (m.t) {
            case 'st':
                Coop.applyState(m);
                this.broadcast(m, link);
                break;
            case 'actor':
                Coop.applyActorDiff(m);
                this.broadcast(m, link);
                break;
            case 'party':
                Coop.applyParty(m, link.id);
                this.broadcast({ t: 'party', ids: $gameParty._actors.slice() }, link);
                break;
            case 'pos':
                m.id = link.id;
                Coop.applyPos(m);
                this.broadcast(m, link);
                break;
            case 'ev':
                Coop.applyEvents(m);
                this.broadcast(m, link);
                break;
            case 'csb':
                Coop.csReceive(m);
                this.broadcast(m, link);
                break;
            case 'inv':
                var pd = this.data()._coopPlayers[link.id] || (this.data()._coopPlayers[link.id] = {});
                pd.inv = m.inv;
                break;
            case 'setOwner':
                Coop.hostSetOwner(link.id, m.actorId, m.owner);
                break;
            case 'give':
                m.from = link.id;
                if (m.to === 'host') Coop.receiveGift(m);
                else {
                    var target = this.linkById(m.to);
                    if (target) target.send(m);
                }
                break;
            case 'breq':
                Coop.hostOnBattleRequest(link, m);
                break;
            case 'binput':
                Coop.hostReceiveInput(link.id, m);
                break;
            case 'bchoice':
                Coop.onBattleChoice(m);
                this.broadcast(m, link);
                break;
            case 'bdone':
            case 'bleave':
                if (Coop.battle && Coop.battle.bid === m.bid) Coop.battleRemoveParticipant(link.id);
                break;
            }
        },

        onHello: function(link, m) {
            if (m.v !== PROTOCOL) {
                link.send({ t: 'reject', reason: 'Разные версии мода' });
                return link.socket.end();
            }
            if (m.game !== G().id) {
                link.send({ t: 'reject', reason: 'У хоста другая игра: ' + G().name });
                return link.socket.end();
            }
            var base = String(m.name || 'Игрок').slice(0, 16).replace(/[^\wА-Яа-яЁё \-]/g, '') || 'Игрок';
            var name = base, n = 2;
            while (name === 'host' || Coop.players.some(function(p) { return p.id === name; })) {
                name = base + n++;
            }
            link.id = name;
            link.name = name;
            link.stage = 'wait';
            Coop.log('hello from', name);
            if (this.inIntro()) this.sendNewGame(link, false);
            else if (this.isWorldReady()) this.beginJoin(link);
            else {
                link.send({ t: 'wait', reason: 'Хост ещё не в игре. Ждём...' });
                if (this.pendingJoins.indexOf(link) < 0) this.pendingJoins.push(link);
            }
        },

        beginJoin: function(link) {
            var pd = this.data()._coopPlayers[link.id];
            var actorId = pd && pd.actorId;
            if (actorId && $gameParty._actors.indexOf(actorId) >= 0 && $gameActors.actor(actorId).isAlive()) {
                Coop.owners[actorId] = link.id;
                return this.welcome(link, actorId);
            }
            link.send({ t: 'pick', actors: this.availableActors(link.id), canCreate: !!G().newGame });
        },

        onPick: function(link, m) {
            if (!link.id) return;
            if (!this.isWorldReady()) {
                link.send({ t: 'wait', reason: 'Хост занят. Ждём...' });
                if (this.pendingJoins.indexOf(link) < 0) this.pendingJoins.push(link);
                return;
            }
            var ok = this.availableActors(link.id).some(function(a) { return a.id === m.actorId; });
            if (!ok) {
                return link.send({ t: 'pick', actors: this.availableActors(link.id), canCreate: !!G().newGame,
                    error: 'Персонаж недоступен' });
            }
            var actorId = m.actorId;
            Coop.clearNpcWaitFlags(actorId);
            if ($gameParty._actors.indexOf(actorId) < 0) $gameParty.addActor(actorId);
            Coop.owners[actorId] = link.id;
            var pd = this.data()._coopPlayers[link.id] || (this.data()._coopPlayers[link.id] = {});
            if (pd.actorId !== actorId) pd.inv = null;
            pd.actorId = actorId;
            this.welcome(link, actorId);
        },

        welcome: function(link, actorId) {
            if (!this.isWorldReady()) {
                if (this.pendingJoins.indexOf(link) < 0) this.pendingJoins.push(link);
                return link.send({ t: 'wait', reason: 'Хост занят. Ждём...' });
            }
            var pd = this.data()._coopPlayers[link.id] || {};
            link.joined = true;
            if (!Coop.players.some(function(p) { return p.id === link.id; })) {
                Coop.players.push({ id: link.id, name: link.name, actorId: actorId });
            } else {
                Coop.players.forEach(function(p) { if (p.id === link.id) p.actorId = actorId; });
            }
            this.data()._coopOwners = Coop.owners;
            Coop.reorderParty();
            Coop.flushOutgoing();
            Coop.syncCachesSilently();
            link.send({
                t: 'welcome',
                id: link.id,
                actorId: actorId,
                snapshot: JsonEx.stringify(DataManager.makeSaveContents()),
                inv: pd.inv || null,
                owners: Coop.owners,
                players: Coop.players,
                bgm: AudioManager.saveBgm(),
                bgs: AudioManager.saveBgs(),
                mapId: $gameMap.mapId(),
                x: $gamePlayer.x,
                y: $gamePlayer.y,
                d: $gamePlayer.direction()
            });
            this.broadcastPlayers();
            this.broadcastOwners();
            Coop.lastPos = '';
            Coop.eventCache = {};
            Coop.ui.toast(link.name + ' присоединился');
            Coop.log('welcomed', link.id, 'actor', actorId);
        },

        update: function() {
            var ng = G().newGame;
            if (this.worldReset && (!ng || SceneManager._scene instanceof Scene_Map)) {
                this.worldReset = false;
                Coop.owners = this.data()._coopOwners;
                Object.keys(this.claims).forEach(function(id) {
                    if (this.claims[id] === 'host') delete this.claims[id];
                }, this);
                this.links.forEach(function(l) {
                    if (!l.id) return;
                    if (l.joined) { l.joined = false; l.stage = 'wait'; l.restart = true; }
                    if (l.stage === 'wait' && this.pendingJoins.indexOf(l) < 0) this.pendingJoins.push(l);
                }, this);
                Coop.players = Coop.players.filter(function(p) { return p.id === 'host'; });
                this.broadcastPlayers();
            }
            var ready = this.isWorldReady();
            if (ng) {
                var intro = this.inIntro();
                this.links.forEach(function(l) {
                    if (!l.id || l.joined || l.socket.destroyed) return;
                    if (l.stage === 'wait' && intro) {
                        this.pendingJoins = this.pendingJoins.filter(function(x) { return x !== l; });
                        this.sendNewGame(l, !!l.restart);
                        l.restart = false;
                    } else if (l.stage === 'handoff' && ready && !$gameMap.isEventRunning()) {
                        this.adoptCharacter(l);
                    }
                }, this);
                if (intro && Coop.frame % 30 === 0) this.pollHostClaim();
            }
            if (!ready) return;
            var joins = this.pendingJoins;
            this.pendingJoins = [];
            joins.forEach(function(l) {
                if (!l.socket.destroyed && !l.joined && (!l.stage || l.stage === 'wait')) this.beginJoin(l);
            }, this);
        },

        // The host's own pick shows up as a lock for guests still choosing.
        pollHostClaim: function() {
            var h = this.hostChosenActor();
            if (h !== this.lastHostClaim) {
                this.lastHostClaim = h;
                this.broadcastLocks();
            }
        }
    };

    Coop.hostMainActor = function() {
        // Select switches are local: on a guest they describe the guest.
        if (Coop.role === 'guest') {
            var hp = Coop.players.find(function(p) { return p.id === 'host'; });
            return hp ? hp.actorId : 0;
        }
        var select = G().selectSwitch;
        for (var id in select) {
            if ($gameSwitches.value(select[id])) return Number(id);
        }
        return $gameParty._actors[0] || 0;
    };

    //-------------------------------------------------------------------------
    // Other players' main characters: the world must treat them as protagonists
    //-------------------------------------------------------------------------

    var otherMainsCache = { frame: -1, set: new Set() };

    Coop.mainOf = function(p) {
        return p.id === 'host' ? Coop.hostMainActor() : p.actorId;
    };

    // Main characters of everyone except me; empty when not connected.
    Coop.otherMains = function() {
        var frame = Graphics.frameCount;
        if (otherMainsCache.frame === frame) return otherMainsCache.set;
        var s = new Set();
        if (Coop.connected() && $gameSwitches) {
            Coop.players.forEach(function(p) {
                if (p.id === Coop.myId) return;
                var a = Coop.mainOf(p);
                if (a) s.add(a);
            });
        }
        otherMainsCache.frame = frame;
        otherMainsCache.set = s;
        return s;
    };

    Coop.selActor = function(switchId) {
        var select = G().selectSwitch;
        for (var id in select) {
            if (select[id] === switchId) return Number(id);
        }
        return 0;
    };

    Coop.isDeathSwitchOf = function(actorId, switchId) {
        var list = G().deathSwitches[actorId];
        return !!list && list.indexOf(switchId) >= 0;
    };

    // Taking a character: its NPC copy must not be "waiting" anywhere.
    Coop.clearNpcWaitFlags = function(actorId) {
        var w = G().npcWait[actorId];
        if (!w) return;
        w.sw.forEach(function(id) { $gameSwitches.setValue(id, false); });
        w.vr.forEach(function(id) { $gameVariables.setValue(id, 0); });
        if ($gameMap) $gameMap.requestRefresh();
    };

    Coop.hostSetOwner = function(requester, actorId, owner) {
        var current = Coop.ownerOf(actorId);
        if (requester !== 'host' && requester !== current) return;
        if (!Coop.isPlayerOnline(owner) || $gameParty._actors.indexOf(actorId) < 0) return;
        Coop.owners[actorId] = owner;
        Coop.host.broadcastOwners();
        Coop.ui.toast($gameActors.actor(actorId).name() + ' → ' + Coop.playerName(owner));
    };

    //=========================================================================
    // Guest
    //=========================================================================

    Coop.guest = {
        link: null,

        connect: function(ip, port, name, callback) {
            if (Coop.role) return callback('Уже подключено');
            var socket = net.connect({ host: ip, port: port });
            var done = false;
            socket.setTimeout(8000);
            socket.on('timeout', function() {
                if (!done) { done = true; socket.destroy(); callback('Нет ответа от хоста'); }
            });
            socket.on('connect', function() {
                done = true;
                socket.setTimeout(0);
                Coop.role = 'guest';
                Coop.guest.link = new Link(socket, Coop.guest.onClose);
                Coop.guest.link.send({ t: 'hello', v: PROTOCOL, game: G().id, name: name });
                Coop.log('connected to', ip, port);
                callback(null);
            });
            socket.on('error', function(e) {
                if (!done) { done = true; callback(e.message); }
            });
        },

        disconnect: function() {
            if (this.link) this.link.socket.destroy();
        },

        onClose: function() {
            Coop.log('disconnected from host');
            var wasReady = Coop.ready || !!Coop.intro;
            Coop.guest.link = null;
            Coop.intro = null;
            Coop.resetSession();
            Coop.ui.toast('Соединение с хостом потеряно');
            if (wasReady) SceneManager.goto(Scene_Title);
        },

        handle: function(m) {
            switch (m.t) {
            case 'reject':
                Coop.ui.status(m.reason);
                return this.disconnect();
            case 'wait':
                if (Coop.intro && Coop.intro.phase === 'intro') return;
                Coop.ui.open();
                return Coop.ui.status(m.reason);
            case 'pick':
                if (Coop.intro) Coop.endIntro();
                return Coop.ui.showPick(m.actors, m.error, m.canCreate);
            case 'newgame':
                if (Coop.intro && !m.restart) {
                    Coop.intro.locks = m.locks || {};
                    return Coop.refreshLockTints();
                }
                if (Coop.battle) return Coop.deferred.push(m);
                return Coop.startIntro(m.locks);
            case 'locks':
                if (!Coop.intro) return;
                Coop.intro.locks = m.locks || {};
                return Coop.refreshLockTints();
            case 'claimOk':
                return Coop.onClaimOk(m.actorId);
            case 'claimDeny':
                if (!Coop.intro) return;
                Coop.intro.pending = 0;
                SoundManager.playBuzzer();
                return Coop.ui.toast(m.reason);
            case 'welcome':
                if (Coop.battle) return Coop.deferred.push(m);
                return Coop.loadWorld(m);
            case 'players':
                Coop.players = m.players;
                Coop.syncPeers();
                Coop.reorderParty();
                if ($gameMap) $gameMap.requestRefresh();
                return;
            case 'owners':
                Coop.owners = m.owners;
                Coop.reorderParty();
                if ($gameMap) $gameMap.requestRefresh();
                return;
            }
            if (!Coop.ready) return;
            switch (m.t) {
            case 'st': return Coop.applyState(m);
            case 'actor':
                if (Coop.battle) return Coop.deferred.push(m);
                return Coop.applyActorDiff(m);
            case 'party': return Coop.applyParty(m, 'host');
            case 'pos': return Coop.applyPos(m);
            case 'ev': return Coop.applyEvents(m);
            case 'csb': return Coop.csReceive(m);
            case 'give':
                if (Coop.battle) return Coop.deferred.push(m);
                return Coop.receiveGift(m);
            case 'bstart': return Coop.onBattleStart(m);
            case 'bdeny': return Coop.onBattleDeny(m);
            case 'bgo': return Coop.onBattleGo(m);
            case 'bwait': return Coop.onBattleWait(m);
            case 'bchoice': return Coop.onBattleChoice(m);
            case 'bend': return Coop.onBattleEndNotice(m);
            case 'toast': return Coop.ui.toast(m.text);
            }
        }
    };

    //-------------------------------------------------------------------------
    // Guest: own character creation and prologue before joining the host
    //-------------------------------------------------------------------------
    // While Coop.intro is set the guest plays offline (ready === false, so
    // nothing is sent or applied); the world it builds is thrown away at the
    // hand-off except the character, its inventory and a few story flags.

    Coop.intro = null;

    Coop.startIntro = function(locks) {
        Coop.log('starting own character creation');
        Coop.csReset();
        if (Coop.spectating) Coop.exitSpectator();
        Coop.ready = false;
        Coop.myActorId = 0;
        Coop.peers.forEach(function(p) { p.removed = true; });
        Coop.peers = new Map();
        Coop.peersVersion++;
        Coop.intro = { phase: 'intro', actorId: 0, locks: locks || {}, pending: 0 };
        DataManager.setupNewGame();
        Coop.intro.baseline = { sw: $gameSwitches._data.slice(), vr: $gameVariables._data.slice() };
        Coop.ui.close();
        SceneManager.goto(Scene_Map);
        Coop.ui.toast('Создайте своего персонажа');
    };

    Coop.endIntro = function() {
        if (!Coop.intro) return;
        Coop.intro = null;
        if ($gameSystem) $gameSystem.enableMenu();
    };

    Coop.isLocked = function(actorId) {
        return !!(Coop.intro && Coop.intro.locks[actorId]);
    };

    Coop.onClaimOk = function(actorId) {
        var it = Coop.intro, ng = G().newGame;
        if (!it) return;
        it.pending = 0;
        if (!(SceneManager._scene instanceof Scene_Map) || $gameMap.mapId() !== ng.selectMap ||
                ng.chooseActors[$gameVariables.value(ng.chooseVar)] !== actorId) return;
        it.actorId = actorId;
        Coop.allowSelect = true;
        try {
            $gameSelfSwitches.setValue([ng.selectMap, ng.selectEvent, 'A'], true);
        } finally {
            Coop.allowSelect = false;
        }
    };

    Coop.updateIntro = function() {
        var it = Coop.intro, ng = G().newGame;
        if (!it || it.phase !== 'intro' || !ng) return;
        if (!(SceneManager._scene instanceof Scene_Map) || SceneManager.isSceneChanging()) return;
        if (Coop.frame % 10 === 0) Coop.refreshLockTints();
        if ($gameMap.mapId() === ng.handoffMap && $gameSwitches.value(G().readySwitch) &&
                !$gameMap.isEventRunning() && !$gamePlayer.isTransferring() && !$gameMessage.isBusy()) {
            Coop.guestHandoff();
        }
    };

    Coop.guestHandoff = function() {
        var it = Coop.intro, ng = G().newGame;
        it.phase = 'handoff';
        $gameSystem.disableMenu();
        var id = it.actorId;
        if (!id) {
            var select = G().selectSwitch;
            for (var a in select) if ($gameSwitches.value(select[a])) id = Number(a);
        }
        var actor = $gameActors.actor(id), keys = {};
        actorKeys(actor).forEach(function(k) { keys[k] = JsonEx.stringify(actor[k]); });
        var sw = [], vr = [];
        ng.mergeSwitches.forEach(function(s) {
            if ($gameSwitches.value(s) && !it.baseline.sw[s]) sw.push(s);
        });
        Object.keys(ng.mergeVars).forEach(function(v) {
            v = Number(v);
            var x = $gameVariables.value(v);
            if (x !== (it.baseline.vr[v] || 0)) vr.push([v, x]);
        });
        Coop.send({
            t: 'charReady', actorId: id, actor: keys, sw: sw, vr: vr,
            inv: { items: $gameParty._items, weapons: $gameParty._weapons, armors: $gameParty._armors, gold: $gameParty._gold }
        });
        Coop.log('character ready, actor', id);
        Coop.ui.open();
        Coop.ui.status('Персонаж готов. Ждём хоста...');
    };

    // Faces of characters someone else has taken are darkened on the select screen.
    Coop.refreshLockTints = function() {
        var ng = G().newGame;
        if (!ng || !Coop.intro && Coop.role !== 'host' || !$gameMap || $gameMap.mapId() !== ng.selectMap) return;
        for (var i = 1; i < ng.chooseActors.length; i++) {
            var pic = $gameScreen.picture(ng.facePicBase + i);
            if (pic) Coop.tintFace(pic, ng.chooseActors[i]);
        }
    };

    Coop.tintFace = function(pic, actorId) {
        var locked = Coop.role === 'host' ? !!Coop.host.claims[actorId] && Coop.host.claims[actorId] !== 'host'
            : Coop.isLocked(actorId);
        var tone = locked ? [-120, -120, -120, 255] : [0, 0, 0, 0];
        if (!pic._tone || pic._tone.join(',') !== tone.join(',')) pic.tint(tone, 0);
    };

    Coop.lockedBy = function(actorId) {
        if (Coop.role === 'host') {
            var o = Coop.host.claims[actorId];
            return o && o !== 'host' ? Coop.playerName(o) : null;
        }
        return Coop.intro ? Coop.intro.locks[actorId] || null : null;
    };

    Coop.loadWorld = function(m) {
        Coop.log('loading world from host, actor', m.actorId);
        Coop.endIntro();
        Coop.csReset();
        Coop.myId = m.id;
        Coop.myActorId = m.actorId;
        Coop.players = m.players;
        Coop.owners = m.owners;
        Coop.loading = true;
        try {
            DataManager.createGameObjects();
            DataManager.extractSaveContents(JsonEx.parse(m.snapshot));
            $gameMap._interpreter = new Game_Interpreter();
            Coop.applyLocalIdentity(m.inv);
        } finally {
            Coop.loading = false;
        }
        // A world that was never saved has no music to restore; use what the
        // host is playing right now.
        $gameSystem._bgmOnSave = m.bgm;
        $gameSystem._bgsOnSave = m.bgs;
        $gameSystem.onAfterLoad();
        $gamePlayer.reserveTransfer(m.mapId, m.x, m.y, m.d, 0);
        $gamePlayer.requestMapReload();
        Coop.ready = true;
        Coop.spectating = false;
        Coop.syncPeers();
        Coop.syncCachesSilently();
        Coop.reorderParty();
        if (!m.actorId) Coop.enterSpectator();
        else $gamePlayer.setTransparent(false);
        SceneManager.goto(Scene_Map);
        Coop.ui.close();
        Coop.ui.toast('Вы в игре!');
    };

    Coop.applyLocalIdentity = function(inv) {
        var data = $gameSwitches._data;
        var select = G().selectSwitch;
        G().extraSelectSwitches.forEach(function(sw) { data[sw] = false; });
        for (var id in select) {
            data[select[id]] = Number(id) === Coop.myActorId;
        }
        var ng = G().newGame, me = Coop.myActorId;
        if (ng) {
            for (var sid in ng.soulSwitch) data[ng.soulSwitch[sid]] = Number(sid) === me;
            Object.keys(ng.genderSwitch).forEach(function(a) { data[ng.genderSwitch[a]] = false; });
            if (ng.genderSwitch[me]) data[ng.genderSwitch[me]] = true;
            // A snapshot taken mid-cutscene would otherwise leave the screen black.
            ng.joinResetSwitches.forEach(function(s) { data[s] = false; });
        }
        $gameParty._items = inv ? inv.items : {};
        $gameParty._weapons = inv ? inv.weapons : {};
        $gameParty._armors = inv ? inv.armors : {};
        $gameParty._gold = inv ? inv.gold : 0;
    };

    Coop.resetSession = function() {
        Coop.role = null;
        Coop.myId = null;
        Coop.ready = false;
        Coop.players = [];
        Coop.peers.forEach(function(p) { p.removed = true; });
        Coop.peers = new Map();
        Coop.peersVersion++;
        Coop.owners = {};
        Coop.battle = null;
        Coop.pendingBattle = null;
        Coop.rng = null;
        Coop.outState = null;
        Coop.deferred = [];
        Coop.csStopFollowing();
        Coop.cs = { seq: 0, dir: null, out: [], follow: null, queue: [], known: {}, camReturn: 0 };
        if (Coop.spectating) Coop.exitSpectator();
    };

    //=========================================================================
    // World state replication (switches, variables, self switches)
    //=========================================================================

    // Guest-side parallel events must not write shared state: the host runs
    // the authoritative copy of those loops.
    Coop.blocksSharedWrite = function(isLocal) {
        // Replayed cutscene commands only draw; the director applied the state.
        if (!isLocal && Coop.ctx === 'mirror' && !Coop.applyingRemote) return true;
        return !isLocal && !Coop.applyingRemote && !Coop.loading && Coop.role === 'guest' &&
            Coop.ready && Coop.ctx === 'parallel';
    };

    Coop.shouldSend = function(isLocal) {
        if (isLocal || Coop.applyingRemote || Coop.loading || !Coop.connected()) return false;
        if (Coop.battle || Coop.ctx === 'mirror') return false;
        return !(Coop.ctx === 'parallel' && Coop.role === 'guest');
    };

    Coop.queueState = function(kind, key, value) {
        var st = Coop.outState || (Coop.outState = { sw: {}, vr: {}, ss: {} });
        st[kind][key] = value;
    };

    Coop.flushOutgoing = function() {
        var st = Coop.outState;
        if (!st) return;
        Coop.outState = null;
        var msg = { t: 'st', sw: [], vr: [], ss: [] };
        Object.keys(st.sw).forEach(function(k) { msg.sw.push([Number(k), st.sw[k]]); });
        Object.keys(st.vr).forEach(function(k) { msg.vr.push([Number(k), st.vr[k]]); });
        Object.keys(st.ss).forEach(function(k) { msg.ss.push([k, st.ss[k]]); });
        Coop.send(msg);
    };

    Coop.applyState = function(m) {
        Coop.applyingRemote = true;
        try {
            m.sw.forEach(function(e) { if (!G().localSwitches.has(e[0])) $gameSwitches.setValue(e[0], e[1]); });
            m.vr.forEach(function(e) { if (!G().localVariables.has(e[0])) $gameVariables.setValue(e[0], e[1]); });
            m.ss.forEach(function(e) { $gameSelfSwitches.setValue(e[0].split(','), e[1]); });
        } finally {
            Coop.applyingRemote = false;
        }
    };

    var _Switches_setValue = Game_Switches.prototype.setValue;
    Game_Switches.prototype.setValue = function(switchId, value) {
        var isLocal = G().localSwitches.has(switchId);
        if (Coop.blocksSharedWrite(isLocal)) return;
        if (value && !Coop.applyingRemote && !Coop.loading) {
            var others = Coop.otherMains(), blocked = false;
            others.forEach(function(a) { if (Coop.isDeathSwitchOf(a, switchId)) blocked = true; });
            if (blocked) {
                Coop.log('blocked death flag of a player character', switchId);
                return;
            }
        }
        var old = this.value(switchId);
        _Switches_setValue.call(this, switchId, value);
        if (old !== !!value && Coop.shouldSend(isLocal)) Coop.queueState('sw', switchId, !!value);
    };

    var _Variables_setValue = Game_Variables.prototype.setValue;
    Game_Variables.prototype.setValue = function(variableId, value) {
        var isLocal = G().localVariables.has(variableId);
        if (Coop.blocksSharedWrite(isLocal)) return;
        var old = this.value(variableId);
        _Variables_setValue.call(this, variableId, value);
        var now = this.value(variableId);
        if (old !== now && Coop.shouldSend(isLocal)) Coop.queueState('vr', variableId, now);
    };

    var _SelfSwitches_setValue = Game_SelfSwitches.prototype.setValue;
    Game_SelfSwitches.prototype.setValue = function(key, value) {
        if (Coop.role && value && Coop.handleSelectScreen(this, key)) return;
        if (Coop.blocksSharedWrite(false)) return;
        var old = this.value(key);
        _SelfSwitches_setValue.call(this, key, value);
        if (old !== !!value && Coop.shouldSend(false)) Coop.queueState('ss', key.join(','), !!value);
    };

    // Character select (map 155): self switch A confirms the pick, B ends name
    // entry. Returns true when the write is swallowed.
    Coop.handleSelectScreen = function(store, key) {
        var ng = G().newGame;
        if (!ng || key[0] !== ng.selectMap || key[1] !== ng.selectEvent) return false;
        if (key[2] === 'A' && !Coop.allowSelect) {
            var actorId = ng.chooseActors[$gameVariables.value(ng.chooseVar)];
            if (Coop.role === 'host') {
                var who = Coop.lockedBy(actorId);
                if (who) {
                    SoundManager.playBuzzer();
                    Coop.ui.toast('Занято: ' + who);
                    return true;
                }
                return false;
            }
            if (!Coop.intro) return false;
            if (Coop.isLocked(actorId)) {
                SoundManager.playBuzzer();
                Coop.ui.toast('Занято: ' + Coop.intro.locks[actorId]);
                return true;
            }
            if (!Coop.intro.pending) {
                Coop.intro.pending = actorId;
                Coop.send({ t: 'claim', actorId: actorId });
            }
            return true;    // confirmed by claimOk
        }
        if (key[2] === 'B' && Coop.role === 'guest' && Coop.intro) {
            // The difficulty page is skipped: the host's world decides it.
            _SelfSwitches_setValue.call(store, key, true);
            _SelfSwitches_setValue.call(store, [key[0], key[1], 'C'], true);
            Coop.ui.toast('Сложность выбирает хост');
            return true;
        }
        return false;
    };

    var _Screen_showPicture = Game_Screen.prototype.showPicture;
    Game_Screen.prototype.showPicture = function(pictureId) {
        _Screen_showPicture.apply(this, arguments);
        var ng = G().newGame;
        if (Coop.role && ng && $gameMap && $gameMap.mapId() === ng.selectMap) {
            var idx = pictureId - ng.facePicBase;
            if (idx >= 1 && idx < ng.chooseActors.length) Coop.tintFace(this.picture(pictureId), ng.chooseActors[idx]);
        }
    };

    var _CommonEvent_update = Game_CommonEvent.prototype.update;
    Game_CommonEvent.prototype.update = function() {
        if (Coop.role === 'guest' && Coop.ready && G().hostOnlyCommonEvents.has(this._commonEventId)) return;
        var prev = Coop.ctx;
        Coop.ctx = 'parallel';
        try {
            _CommonEvent_update.call(this);
        } finally {
            Coop.ctx = prev;
        }
    };

    var _Event_updateParallel = Game_Event.prototype.updateParallel;
    Game_Event.prototype.updateParallel = function() {
        var prev = Coop.ctx;
        if (Coop.isMapFollower()) Coop.ctx = 'parallel';
        try {
            _Event_updateParallel.call(this);
        } finally {
            Coop.ctx = prev;
        }
    };

    //=========================================================================
    // Partners' characters are protagonists, not NPCs
    //=========================================================================
    // Termina scripts ask "IF <select X> OFF" to mean "X is an NPC here": such
    // blocks recruit, dismiss, wander off or kill the NPC copy. Select switches
    // stay local (thousands of ON checks pick per-character scenes), so these
    // OFF checks are answered as if the partner's switch were on.

    var _cmd111 = Game_Interpreter.prototype.command111;
    Game_Interpreter.prototype.command111 = function() {
        var p = this._params;
        var others = Coop.otherMains();
        if (others.size) {
            if (p[0] === 0 && p[2] === 1 && others.has(Coop.selActor(p[1]))) return this.coopBranch(false);
            if (p[0] === 4 && p[2] === 0 && others.has(p[1]) && Coop.isLifecycleBlock(this._list, this._index, p[1])) {
                return this.coopBranch(false);
            }
        }
        return _cmd111.call(this);
    };

    Game_Interpreter.prototype.coopBranch = function(result) {
        this._branch[this._indent] = result;
        if (result === false) this.skipBranch();
        return true;
    };

    // "IF actor X in party" whose body dismisses X or marks X dead.
    var lifecycleCache = new WeakMap();
    Coop.isLifecycleBlock = function(list, index, actorId) {
        var byIndex = lifecycleCache.get(list);
        if (!byIndex) lifecycleCache.set(list, byIndex = {});
        var key = index + ':' + actorId;
        if (key in byIndex) return byIndex[key];
        var indent = list[index].indent, removes = false, adds = false, kills = false;
        for (var i = index + 1; i < list.length; i++) {
            var c = list[i];
            if (c.indent <= indent) break;
            if (c.code === 129 && c.parameters[0] === actorId) {
                if (c.parameters[1] === 1) removes = true;
                else adds = true;
            }
            if (c.code === 121 && c.parameters[2] === 0) {
                for (var s = c.parameters[0]; s <= c.parameters[1]; s++) {
                    if (Coop.isDeathSwitchOf(actorId, s)) kills = true;
                }
            }
        }
        // remove-then-add is a party rearrange (CE70), not a dismissal
        return (byIndex[key] = kills || (removes && !adds));
    };

    // Pages that only hide an NPC (no image, no commands) behind a select
    // switch: see the partner's switch as on so the NPC copy disappears.
    var virtualSelect = null;
    var _Switches_value = Game_Switches.prototype.value;
    Game_Switches.prototype.value = function(switchId) {
        if (virtualSelect && virtualSelect.has(switchId)) return true;
        return _Switches_value.call(this, switchId);
    };

    var _Event_meetsConditions = Game_Event.prototype.meetsConditions;
    Game_Event.prototype.meetsConditions = function(page) {
        var c = page.conditions, img = page.image;
        if (!img.characterName && !img.tileId && page.trigger === 0 && page.list.length <= 1) {
            var others = Coop.otherMains(), v = null;
            [c.switch1Valid && c.switch1Id, c.switch2Valid && c.switch2Id].forEach(function(s) {
                if (s && others.has(Coop.selActor(s))) (v || (v = new Set())).add(s);
            });
            if (v) {
                virtualSelect = v;
                try {
                    return _Event_meetsConditions.call(this, page);
                } finally {
                    virtualSelect = null;
                }
            }
        }
        return _Event_meetsConditions.call(this, page);
    };

    var _Party_removeActor = Game_Party.prototype.removeActor;
    Game_Party.prototype.removeActor = function(actorId) {
        if (!Coop.applyingRemote && this._actors.indexOf(actorId) >= 0 && Coop.otherMains().has(actorId)) {
            Coop.log('blocked script removal of player character', actorId);
            return;
        }
        _Party_removeActor.call(this, actorId);
    };

    // The sacrifice circle must not pick a partner's character.
    var _cmd122 = Game_Interpreter.prototype.command122;
    Game_Interpreter.prototype.command122 = function() {
        var result = _cmd122.call(this);
        var ce = $dataCommonEvents[G().sacrificeCommonEvent];
        var v = G().sacrificeVariable;
        if (ce && this._list === ce.list && this._params[0] <= v && this._params[1] >= v &&
                Coop.otherMains().has($gameVariables.value(v))) {
            $gameVariables.setValue(v, 0);
            Coop.ui.toast('Нельзя выбрать персонажа напарника');
        }
        return result;
    };

    // "Main character died: dismiss everyone" makes no sense while a partner
    // still lives; game over itself is intercepted separately.
    var _cmd117 = Game_Interpreter.prototype.command117;
    Game_Interpreter.prototype.command117 = function() {
        if (this._params[0] === G().mainDeadCommonEvent && Coop.connected() && Coop.someoneElseAlive()) {
            return true;
        }
        return _cmd117.call(this);
    };

    //=========================================================================
    // Actors, party, inventory
    //=========================================================================

    function isSerializable(value) {
        return !(value && typeof value === 'object' &&
            ((window.PIXI && value instanceof PIXI.DisplayObject) || value instanceof Bitmap));
    }

    function actorKeys(actor) {
        return Object.keys(actor).filter(function(k) {
            return !BATTLER_SKIP_KEYS.has(k) && isSerializable(actor[k]);
        });
    }

    Coop.pollActors = function(sendChanges) {
        var data = $gameActors._data;
        for (var id = 1; id < data.length; id++) {
            var actor = data[id];
            if (!actor) continue;
            var cache = Coop.actorCache[id] || (Coop.actorCache[id] = {});
            var diff = null;
            actorKeys(actor).forEach(function(k) {
                var s = JsonEx.stringify(actor[k]);
                if (cache[k] !== s) {
                    cache[k] = s;
                    (diff || (diff = {}))[k] = s;
                }
            });
            if (diff && sendChanges) Coop.send({ t: 'actor', id: id, k: diff });
        }
    };

    Coop.applyActorDiff = function(m) {
        var actor = $gameActors.actor(m.id);
        if (!actor) return;
        var cache = Coop.actorCache[m.id] || (Coop.actorCache[m.id] = {});
        var graphicsChanged = false;
        Object.keys(m.k).forEach(function(k) {
            actor[k] = JsonEx.parse(m.k[k]);
            cache[k] = m.k[k];
            if (/^_(character|face|battler)/.test(k)) graphicsChanged = true;
        });
        if (graphicsChanged && $gamePlayer) $gamePlayer.refresh();
    };

    Coop.sendAllActors = function() {
        $gameParty.members().forEach(function(actor) {
            var id = actor.actorId();
            var all = {};
            actorKeys(actor).forEach(function(k) { all[k] = JsonEx.stringify(actor[k]); });
            Coop.send({ t: 'actor', id: id, k: all });
        });
    };

    Coop.pollParty = function() {
        var key = $gameParty._actors.slice().sort(function(a, b) { return a - b; }).join(',');
        if (key === Coop.partyCache) return;
        var before = Coop.partyCache ? Coop.partyCache.split(',').map(Number) : [];
        Coop.partyCache = key;
        // Companions recruited by this player belong to this player.
        $gameParty._actors.forEach(function(id) {
            if (before.indexOf(id) < 0 && !Coop.owners[id]) {
                if (Coop.role === 'host') Coop.owners[id] = 'host';
            }
        });
        Coop.send({ t: 'party', ids: $gameParty._actors.slice() });
        if (Coop.role === 'host') Coop.host.broadcastOwners();
    };

    // Host: guests need to know who the host plays (it decides their OFF checks).
    Coop.pollHostMain = function() {
        if (Coop.role === 'host' && Coop.hostMainActor() !== Coop.lastHostMain) Coop.host.broadcastPlayers();
    };

    Coop.applyParty = function(m, fromId) {
        var before = $gameParty._actors.slice();
        $gameParty._actors = m.ids.slice();
        if (Coop.role === 'host') {
            m.ids.forEach(function(id) {
                if (before.indexOf(id) < 0 && !Coop.owners[id]) Coop.owners[id] = fromId;
            });
            Coop.host.broadcastOwners();
        }
        Coop.partyCache = $gameParty._actors.slice().sort(function(a, b) { return a - b; }).join(',');
        Coop.reorderParty();
        $gameMap.requestRefresh();
    };

    // Local party order: my characters first (my main one leads), then others.
    Coop.reorderParty = function() {
        if (!$gameParty || !$gamePlayer || Coop.battle) return;
        var ids = $gameParty._actors;
        var main = Coop.role === 'host' ? Coop.hostMainActor() : Coop.myActorId;
        var mine = ids.filter(function(id) { return Coop.isMine(id); });
        mine.sort(function(a, b) { return (b === main) - (a === main); });
        var others = ids.filter(function(id) { return mine.indexOf(id) < 0; });
        var order = mine.concat(others);
        if (order.join(',') !== ids.join(',')) {
            $gameParty._actors = order;
            $gamePlayer.refresh();
        }
    };

    Coop.pollInventory = function() {
        if (Coop.role !== 'guest') return;
        var inv = { items: $gameParty._items, weapons: $gameParty._weapons, armors: $gameParty._armors, gold: $gameParty._gold };
        var s = JSON.stringify(inv);
        if (s !== Coop.invCache) {
            Coop.invCache = s;
            Coop.send({ t: 'inv', inv: inv });
        }
    };

    Coop.syncCachesSilently = function() {
        Coop.pollActors(false);
        Coop.partyCache = $gameParty._actors.slice().sort(function(a, b) { return a - b; }).join(',');
        Coop.outState = null;
    };

    // Followers show only the characters this player controls.
    var _Follower_actor = Game_Follower.prototype.actor;
    Game_Follower.prototype.actor = function() {
        if (!Coop.connected()) return _Follower_actor.call(this);
        if (Coop.spectating) return null;
        return Coop.myMembers()[this._memberIndex];
    };

    //=========================================================================
    // Items: personal inventories, gifts
    //=========================================================================

    Coop.isLocalActing = function() {
        var b = Coop.battle;
        if (!b || !$gameParty.inBattle()) return true;
        var s = BattleManager._subject;
        if (s && s.isActor && s.isActor()) return Coop.inputOwner(s.actorId()) === Coop.myId;
        if (b.participants.indexOf(b.initiator) >= 0) return b.initiator === Coop.myId;
        return Coop.myId === 'host';
    };

    var _Party_gainItem = Game_Party.prototype.gainItem;
    Game_Party.prototype.gainItem = function(item, amount, includeEquip) {
        if (!Coop.isLocalActing()) return;
        _Party_gainItem.call(this, item, amount, includeEquip);
    };

    var _Party_gainGold = Game_Party.prototype.gainGold;
    Game_Party.prototype.gainGold = function(amount) {
        if (!Coop.isLocalActing()) return;
        _Party_gainGold.call(this, amount);
    };

    // A partner's character uses the partner's items; this machine only
    // simulates the effect.
    var _meetsItemConditions = Game_BattlerBase.prototype.meetsItemConditions;
    Game_BattlerBase.prototype.meetsItemConditions = function(item) {
        if (Coop.battle && $gameParty.inBattle() && this.isActor() &&
                Coop.inputOwner(this.actorId()) !== Coop.myId) {
            return this.meetsUsableItemConditions(item);
        }
        return _meetsItemConditions.call(this, item);
    };

    function itemKind(item) {
        if (DataManager.isWeapon(item)) return 'w';
        if (DataManager.isArmor(item)) return 'a';
        return 'i';
    }

    function itemFromKind(kind, id) {
        if (kind === 'w') return $dataWeapons[id];
        if (kind === 'a') return $dataArmors[id];
        return $dataItems[id];
    }

    Coop.giveItem = function(to, item, amount) {
        amount = Math.min(amount, $gameParty.numItems(item));
        if (amount <= 0) return false;
        $gameParty.loseItem(item, amount);
        var m = { t: 'give', to: to, from: Coop.myId, k: itemKind(item), id: item.id, n: amount };
        if (Coop.role === 'host') {
            var link = Coop.host.linkById(to);
            if (link) link.send(m);
        } else {
            Coop.send(m);
        }
        Coop.ui.toast('Передано ' + Coop.playerName(to) + ': ' + item.name + ' ×' + amount);
        return true;
    };

    Coop.receiveGift = function(m) {
        var item = itemFromKind(m.k, m.id);
        if (!item) return;
        _Party_gainItem.call($gameParty, item, m.n);
        SoundManager.playShop();
        Coop.ui.toast(Coop.playerName(m.from) + ' передал вам: ' + item.name + ' ×' + m.n);
    };

    //=========================================================================
    // Remote players on the map
    //=========================================================================

    function Game_CoopPeer() {
        this.initialize.apply(this, arguments);
    }

    Game_CoopPeer.prototype = Object.create(Game_Character.prototype);
    Game_CoopPeer.prototype.constructor = Game_CoopPeer;

    Game_CoopPeer.prototype.initialize = function(id) {
        Game_Character.prototype.initialize.call(this);
        this.coopId = id;
        this.mapId = 0;
        this.state = 'title';
        this.spectating = false;
        this.removed = false;
        this.queue = [];
        this.setThrough(true);
    };

    // Like locate(), but safe while map data is still loading.
    Game_CoopPeer.prototype.place = function(x, y) {
        this._x = this._realX = x;
        this._y = this._realY = y;
    };

    Game_CoopPeer.prototype.applyState = function(m) {
        var mapChanged = this.mapId !== m.m;
        this.mapId = m.m;
        this.state = m.st;
        this.spectating = !!m.sp;
        this.hidden = !!m.tr;
        this.setMoveSpeed(m.s + (m.dash ? 1 : 0));
        if (this._characterName !== m.cn || this._characterIndex !== m.ci) this.setImage(m.cn, m.ci);
        if (mapChanged) {
            this.queue = [];
            this.place(m.x, m.y);
        } else {
            var last = this.queue.length ? this.queue[this.queue.length - 1] : { x: this._x, y: this._y };
            if (last.x !== m.x || last.y !== m.y) this.queue.push({ x: m.x, y: m.y });
        }
        this._targetDir = m.d;
    };

    Game_CoopPeer.prototype.update = function() {
        if (this.queue.length > 4) {
            var last = this.queue[this.queue.length - 1];
            this.queue = [];
            this.place(last.x, last.y);
        }
        if (!this.isMoving() && this.queue.length) {
            var next = this.queue.shift();
            var dx = next.x - this._x, dy = next.y - this._y;
            if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
                if (dx && dy) this.setDirection(this._targetDir || (dx > 0 ? 6 : 4));
                else this.setDirection(dx > 0 ? 6 : dx < 0 ? 4 : dy > 0 ? 2 : 8);
                this._x = next.x;
                this._y = next.y;
            } else {
                this.place(next.x, next.y);
            }
        }
        if (!this.isMoving() && !this.queue.length && this._targetDir) this.setDirection(this._targetDir);
        Game_Character.prototype.update.call(this);
    };

    Game_CoopPeer.prototype.isVisibleHere = function() {
        return !this.removed && !this.spectating && !this.hidden && this.state !== 'title' &&
            $gameMap && this.mapId === $gameMap.mapId();
    };

    Coop.syncPeers = function() {
        Coop.players.forEach(function(p) {
            if (p.id !== Coop.myId && !Coop.peers.has(p.id)) {
                var peer = new Game_CoopPeer(p.id);
                peer.name = p.name;
                Coop.peers.set(p.id, peer);
                Coop.peersVersion++;
            }
        });
        Coop.peers.forEach(function(peer, id) {
            if (!Coop.isPlayerOnline(id)) Coop.removePeer(id);
        });
    };

    Coop.removePeer = function(id) {
        var peer = Coop.peers.get(id);
        if (!peer) return;
        peer.removed = true;
        Coop.peers.delete(id);
        Coop.peersVersion++;
    };

    Coop.applyPos = function(m) {
        if (m.id === Coop.myId) return;
        if (!Coop.peers.has(m.id)) Coop.syncPeers();
        var peer = Coop.peers.get(m.id);
        if (!peer) return;
        var arrived = peer.mapId !== m.m && m.m === $gameMap.mapId();
        peer.applyState(m);
        if (arrived) Coop.eventCache = {};
    };

    Coop.sendPos = function() {
        if (!$gamePlayer || !$gameMap) return;
        var leader = $gameParty.leader();
        var m = {
            t: 'pos', id: Coop.myId,
            m: $gameMap.mapId(), x: $gamePlayer.x, y: $gamePlayer.y, d: $gamePlayer.direction(),
            s: $gamePlayer.moveSpeed(), dash: $gamePlayer.isDashing(),
            cn: leader && !Coop.spectating ? leader.characterName() : '',
            ci: leader && !Coop.spectating ? leader.characterIndex() : 0,
            sp: Coop.spectating, st: Coop.sceneState(), tr: $gamePlayer.isTransparent()
        };
        var key = [m.m, m.x, m.y, m.d, m.s, m.dash, m.cn, m.ci, m.sp, m.st, m.tr].join('|');
        if (key === Coop.lastPos && Coop.frame % 60 !== 0) return;
        Coop.lastPos = key;
        Coop.send(m);
    };

    function Sprite_CoopPeer() {
        this.initialize.apply(this, arguments);
    }

    Sprite_CoopPeer.prototype = Object.create(Sprite_Character.prototype);
    Sprite_CoopPeer.prototype.constructor = Sprite_CoopPeer;

    Sprite_CoopPeer.prototype.initialize = function(peer) {
        Sprite_Character.prototype.initialize.call(this, peer);
        var bitmap = new Bitmap(160, 24);
        bitmap.fontSize = 16;
        bitmap.outlineWidth = 4;
        bitmap.drawText(peer.name || peer.coopId, 0, 0, 160, 24, 'center');
        this._nameSprite = new Sprite(bitmap);
        this._nameSprite.anchor.x = 0.5;
        this._nameSprite.anchor.y = 1;
        this.addChild(this._nameSprite);
    };

    Sprite_CoopPeer.prototype.update = function() {
        Sprite_Character.prototype.update.call(this);
        this.visible = this._character.isVisibleHere() && !!this._character.characterName();
        this._nameSprite.y = -(this.patternHeight() || 48) - 2;
    };

    var _Spriteset_createCharacters = Spriteset_Map.prototype.createCharacters;
    Spriteset_Map.prototype.createCharacters = function() {
        _Spriteset_createCharacters.call(this);
        this._coopSprites = new Map();
        this._coopPeersVersion = -1;
        this.updateCoopSprites();
    };

    Spriteset_Map.prototype.updateCoopSprites = function() {
        if (this._coopPeersVersion === Coop.peersVersion) return;
        this._coopPeersVersion = Coop.peersVersion;
        this._coopSprites.forEach(function(sprite, peer) {
            if (peer.removed) {
                this._tilemap.removeChild(sprite);
                var index = this._characterSprites.indexOf(sprite);
                if (index >= 0) this._characterSprites.splice(index, 1);
                this._coopSprites.delete(peer);
            }
        }, this);
        Coop.peers.forEach(function(peer) {
            if (this._coopSprites.has(peer)) return;
            var sprite = new Sprite_CoopPeer(peer);
            this._coopSprites.set(peer, sprite);
            this._characterSprites.push(sprite);
            this._tilemap.addChild(sprite);
        }, this);
    };

    var _Spriteset_update = Spriteset_Map.prototype.update;
    Spriteset_Map.prototype.update = function() {
        if (this._coopSprites) this.updateCoopSprites();
        _Spriteset_update.call(this);
    };

    //=========================================================================
    // Map event ownership: the first player on a map simulates its events
    //=========================================================================

    Coop.mapOwnerId = function() {
        if (!$gameMap) return Coop.myId;
        var mapId = $gameMap.mapId();
        // While a shared cutscene runs, its director simulates the map.
        var cs = Coop.cs;
        if (cs.dir && cs.dir.sent && cs.dir.m === mapId) return Coop.myId;
        if (cs.follow && cs.follow.m === mapId && Coop.isPlayerOnline(cs.follow.dir)) return cs.follow.dir;
        for (var dirId in cs.known) {
            if (dirId !== Coop.myId && cs.known[dirId].m === mapId && Coop.isPlayerOnline(dirId)) return dirId;
        }
        for (var i = 0; i < Coop.players.length; i++) {
            var p = Coop.players[i];
            if (p.id === Coop.myId) return p.id;
            var peer = Coop.peers.get(p.id);
            if (peer && peer.mapId === mapId && peer.state !== 'title') return p.id;
        }
        return Coop.myId;
    };

    Coop.isMapFollower = function() {
        return Coop.connected() && Coop.mapOwnerId() !== Coop.myId;
    };

    var _Event_updateSelfMovement = Game_Event.prototype.updateSelfMovement;
    Game_Event.prototype.updateSelfMovement = function() {
        if (Coop.isMapFollower()) return;
        _Event_updateSelfMovement.call(this);
    };

    // Map cutscenes (autorun) play only for the player who simulates the map.
    var _Event_checkEventTriggerAuto = Game_Event.prototype.checkEventTriggerAuto;
    Game_Event.prototype.checkEventTriggerAuto = function() {
        if (this._trigger === 3 && (Coop.isMapFollower() || Coop.csFollowing())) return;
        _Event_checkEventTriggerAuto.call(this);
    };

    Coop.sendEvents = function() {
        var mapId = $gameMap.mapId();
        var shared = false;
        Coop.peers.forEach(function(peer) { if (peer.mapId === mapId && peer.state !== 'title') shared = true; });
        if (!shared) {
            Coop.eventCache = {};
            return;
        }
        if (Coop.eventCacheMap !== mapId) {
            Coop.eventCache = {};
            Coop.eventCacheMap = mapId;
        }
        var list = [];
        var baseCount = $dataMap ? $dataMap.events.length : 0;
        $gameMap.events().forEach(function(ev) {
            // Events spawned at runtime (GALV_EventSpawner) have no stable ids.
            if (ev.eventId() >= baseCount || (window.Game_SpawnEvent && ev instanceof Game_SpawnEvent)) return;
            var sig = [ev.eventId(), ev._x, ev._y, ev._direction, ev._pageIndex, ev._erased ? 1 : 0,
                ev._characterName, ev._characterIndex, ev._opacity, ev._transparent ? 1 : 0,
                ev._moveSpeed, ev._through ? 1 : 0, ev._stepAnime ? 1 : 0];
            var key = sig.join('|');
            if (Coop.eventCache[sig[0]] !== key) {
                Coop.eventCache[sig[0]] = key;
                list.push(sig);
            }
        });
        if (list.length) Coop.send({ t: 'ev', m: mapId, l: list });
    };

    Coop.applyEvents = function(m) {
        if (!$gameMap || !$dataMap || $gamePlayer.isTransferring() || m.m !== $gameMap.mapId() ||
                !Coop.isMapFollower()) return;
        m.l.forEach(function(sig) {
            var ev = $gameMap.event(sig[0]);
            if (!ev) return;
            if (sig[5]) {
                if (!ev._erased) ev.erase();
                return;
            }
            if (ev._pageIndex !== sig[4] || ev._moveRouteForcing || ev._erased) return;
            var dx = sig[1] - ev._x, dy = sig[2] - ev._y;
            if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && !ev.isMoving()) {
                ev._x = sig[1];
                ev._y = sig[2];
            } else if (dx || dy) {
                ev.locate(sig[1], sig[2]);
            }
            ev._direction = sig[3];
            if (ev._characterName !== sig[6] || ev._characterIndex !== sig[7]) ev.setImage(sig[6], sig[7]);
            ev._opacity = sig[8];
            ev._transparent = !!sig[9];
            if (sig.length > 10) {
                ev._moveSpeed = sig[10];
                ev._through = !!sig[11];
                ev._stepAnime = !!sig[12];
            }
            if ((dx || dy) && !Coop.spectating) {
                ev.checkEventTriggerTouch($gameMap.roundXWithDirection(ev._x, ev._direction),
                    $gameMap.roundYWithDirection(ev._y, ev._direction));
                ev.checkEventTriggerTouch(ev._x, ev._y);
            }
        });
    };

    //=========================================================================
    // Shared cutscenes: the director runs the event, partners watch a replay
    //=========================================================================
    // Only the director's interpreter runs the event, so every branch, write,
    // item, battle and transfer happens once. Presentation (messages, pictures,
    // screen effects, sound, camera, story transfers) is streamed and replayed
    // on the partners' machines while their own player is frozen. Event
    // movement already arrives through 'ev'.

    // Codes replayed one-shot through the real command implementation.
    var CS_REPLAY = new Set([211, 212, 213, 216, 221, 222, 223, 224, 225, 231, 232, 233, 234,
        235, 236, 241, 242, 243, 244, 245, 246, 249, 250, 251, 261, 282, 283, 284]);
    // An action-button event with any of these is a cutscene, not a plain "examine".
    var CS_CINEMATIC = new Set([201, 205, 211, 212, 213, 221, 222, 223, 224, 225, 231, 232, 236,
        241, 245, 249, 261]);
    var CS_PLUGINS = new Set(['HorrorEffects', 'LAYER', 'LAYER_S', 'GabText', 'GabSpriteName',
        'GabSpriteIndex', 'GabFaceName', 'GabFaceIndex', 'GabActor', 'GabSound', 'ShowGab', 'ForceGab',
        'ClearGab', 'createFilter', 'setFilter', 'enableFilter', 'moveFilter', 'moveFilterQ',
        'eraseFilter', 'eraseFilterAfterMove', 'setFilterSpeed', 'Light', 'tint', 'VISRANGE',
        'MSE', 'MSEE', 'MSED']);
    // Whole-line match, plain literal arguments only (no nested calls).
    var CS_SCRIPT_LINE = /^\s*(Galv\.(LG|ZOOM)|ysp\.VideoPlayer)\.\w+\([\w\s.,'"\/-]*\);?\s*$/;
    Coop.isReplayableScript = function(text) {
        var lines = String(text).split('\n').filter(function(l) { return l.trim(); });
        return lines.length > 0 && lines.every(function(l) { return CS_SCRIPT_LINE.test(l); });
    };
    Coop.isReplayableCommand = function(code, params) {
        if (code === 355) return typeof params[0] === 'string' && Coop.isReplayableScript(params[0]);
        if (code === 356) return CS_PLUGINS.has(String(params[0]).split(' ')[0]);
        return CS_REPLAY.has(code);
    };
    // Wait flag index per code: replays never wait.
    var CS_WAIT_FLAG = { 212: 2, 213: 2, 223: 2, 224: 2, 225: 3, 232: 11, 234: 3, 236: 3 };

    Coop.csFollowing = function() {
        var f = Coop.cs.follow;
        if (!f || !Coop.connected()) return false;
        return !f.graceUntil || Graphics.frameCount < f.graceUntil;
    };

    // The world was replaced (load, new game, title, joining): drop all scenes.
    Coop.csReset = function() {
        var d = Coop.cs.dir;
        if (d && d.sent) Coop.cs.out.push({ k: 'end', c: d.c });
        Coop.cs.dir = null;
        Coop.csStopFollowing(true);
        Coop.cs.known = {};
        Coop.cs.queue = [];
    };

    // A director whose interpreter was replaced or stopped must still say 'end'.
    // Also the heartbeat: sent from every scene, so battles and shops inside a
    // cutscene don't time the watcher out.
    Coop.csDirectorTick = function() {
        var d = Coop.cs.dir;
        if (!d || !d.sent) return;
        var it = $gameMap && $gameMap._interpreter;
        if (!it || it._coopCs !== d || !it.isRunning()) {
            Coop.cs.dir = null;
            Coop.csEmit(d, { k: 'end' });
            return;
        }
        if (Graphics.frameCount - (d.hbAt || 0) >= 30) {
            d.hbAt = Graphics.frameCount;
            Coop.csEmit(d, { k: 'hb' });
        }
    };

    Coop.peerOnMyMap = function() {
        var mapId = $gameMap.mapId(), found = false;
        Coop.peers.forEach(function(p) { if (p.mapId === mapId && p.state !== 'title') found = true; });
        return found;
    };

    var cinematicCache = new WeakMap();
    Coop.isCinematicList = function(list, depth) {
        if (!list) return false;
        if (cinematicCache.has(list)) return cinematicCache.get(list);
        var result = list.some(function(c) {
            if (CS_CINEMATIC.has(c.code)) return true;
            if (c.code === 356) return CS_PLUGINS.has(String(c.parameters[0]).split(' ')[0]);
            if (c.code === 117 && (depth || 0) < 2) {
                var ce = $dataCommonEvents[c.parameters[0]];
                return !!ce && Coop.isCinematicList(ce.list, (depth || 0) + 1);
            }
            return false;
        });
        cinematicCache.set(list, result);
        return result;
    };

    //--- director ------------------------------------------------------------

    // Non-enumerable, so a save made during a scene doesn't carry them.
    function csFields(it) {
        if (!('_coopCs' in it) || Object.prototype.propertyIsEnumerable.call(it, '_coopCs')) {
            Object.defineProperty(it, '_coopCs', { value: null, writable: true, enumerable: false, configurable: true });
            Object.defineProperty(it, '_coopCsRoot', { value: false, writable: true, enumerable: false, configurable: true });
        }
    }

    var _Interp_setup = Game_Interpreter.prototype.setup;
    Game_Interpreter.prototype.setup = function(list, eventId) {
        csFields(this);
        if (this._coopCsRoot) Coop.csFinish(this);
        _Interp_setup.call(this, list, eventId);
        this._coopCs = null;
        this._coopCsRoot = false;
        Coop.csMaybeDirect(this, list, eventId);
    };

    Coop.csMaybeDirect = function(it, list, eventId) {
        if (!$gameMap || it !== $gameMap._interpreter || !Coop.connected() || Coop.spectating ||
                $gameParty.inBattle() || Coop.cs.follow) return;
        if (!Coop.peerOnMyMap()) return;
        var ev = eventId > 0 && $gameMap.event(eventId), src;
        if (ev) {
            src = ev._trigger === 3 ? 'auto' : 'action';
            if (src === 'action' && !Coop.isCinematicList(list)) return;
        } else if (Coop.csAutorunCE && Coop.isCinematicList(list)) {
            src = 'auto';
            ev = $gamePlayer;
        } else {
            return;    // items, books and other personal common events
        }
        // Lazy: 'begin' goes out with the first streamed packet, so pure-logic
        // autoruns never freeze the partner.
        it._coopCs = Coop.cs.dir = { c: Coop.myId + ':' + (++Coop.cs.seq), ev: eventId, m: $gameMap.mapId(),
            src: src, x: ev.x, y: ev.y, sent: false, mid: 0, pageCount: 0, lastMsg: null, lastCam: '', camAt: 0 };
        it._coopCsRoot = true;
    };

    var _Interp_setupChild = Game_Interpreter.prototype.setupChild;
    Game_Interpreter.prototype.setupChild = function(list, eventId) {
        _Interp_setupChild.call(this, list, eventId);
        if (this._coopCs && this._childInterpreter) {
            csFields(this._childInterpreter);
            this._childInterpreter._coopCs = this._coopCs;
        }
    };

    var _Interp_terminate = Game_Interpreter.prototype.terminate;
    Game_Interpreter.prototype.terminate = function() {
        var root = this._coopCsRoot;
        _Interp_terminate.call(this);
        if (root) Coop.csFinish(this);
    };

    Coop.csFinish = function(it) {
        var d = it._coopCs;
        it._coopCs = null;
        it._coopCsRoot = false;
        if (Coop.cs.dir === d) Coop.cs.dir = null;
        if (d && d.sent) {
            Coop.csEmit(d, Coop.csKeyframe(d));
            Coop.csEmit(d, { k: 'end' });
        }
    };

    var _Interp_executeCommand = Game_Interpreter.prototype.executeCommand;
    Game_Interpreter.prototype.executeCommand = function() {
        var d = this._coopCs;
        if (!d) return _Interp_executeCommand.call(this);
        var cmd = this.currentCommand(), idx = this._index;
        var transferring = $gamePlayer.isTransferring();
        var pre = cmd ? Coop.csPrepare(this, cmd) : null;
        var ok = _Interp_executeCommand.call(this);
        // Many commands (text, fades, transfer) return false after advancing.
        var executed = ok || this._index !== idx;
        if (executed && cmd && Coop.connected()) {
            try {
                Coop.csAfter(this, d, cmd, pre, idx, transferring);
            } catch (e) {
                Coop.log('cs stream error', cmd.code, e.message);
            }
        }
        return ok;
    };

    Coop.csPrepare = function(it, cmd) {
        var c = cmd.code;
        if (!CS_REPLAY.has(c)) return null;
        var p = JSON.parse(JSON.stringify(cmd.parameters));
        if (CS_WAIT_FLAG[c] !== undefined) p[CS_WAIT_FLAG[c]] = false;
        if ((c === 231 || c === 232) && p[3] === 1) {
            p[4] = $gameVariables.value(p[4]);
            p[5] = $gameVariables.value(p[5]);
            p[3] = 0;
        }
        if (c === 212 || c === 213) {
            if (p[0] < 0) p[0] = 'P';
            else if (p[0] === 0) p[0] = it._eventId;
        }
        return p;
    };

    Coop.csAfter = function(it, d, cmd, pre, idx, wasTransferring) {
        var c = cmd.code;
        if (c >= 101 && c <= 105) {
            if ($gameMessage.isBusy()) Coop.csSendMessage(d);
            return;
        }
        if (c === 201) {
            if (!wasTransferring && $gamePlayer.isTransferring()) {
                d.m = $gamePlayer._newMapId;
                Coop.csEmit(d, { k: 'xfer', m: $gamePlayer._newMapId, x: $gamePlayer._newX,
                    y: $gamePlayer._newY, d: $gamePlayer._newDirection, f: $gamePlayer._fadeType });
            }
            return;
        }
        if (c === 355) {
            var s = Coop.scriptText(it._list, idx);
            if (Coop.isReplayableScript(s)) {
                Coop.csEmit(d, { k: 'cmd', code: 355, p: [s], ev: it._eventId });
            }
            return;
        }
        if (c === 356) {
            if (CS_PLUGINS.has(String(cmd.parameters[0]).split(' ')[0])) {
                Coop.csEmit(d, { k: 'cmd', code: 356, p: cmd.parameters.slice(), ev: it._eventId });
            }
            return;
        }
        if (CS_REPLAY.has(c)) Coop.csEmit(d, { k: 'cmd', code: c, p: pre || cmd.parameters, ev: it._eventId });
    };

    Coop.scriptText = function(list, idx) {
        var s = list[idx].parameters[0] + '\n';
        for (var i = idx + 1; list[i] && list[i].code === 655; i++) s += list[i].parameters[0] + '\n';
        return s;
    };

    Coop.csEmit = function(d, pkt) {
        if (!d.sent) {
            d.sent = true;
            Coop.cs.out.push({ k: 'begin', c: d.c, dir: Coop.myId, m: d.m, ev: d.ev, src: d.src, x: d.x, y: d.y });
            Coop.cs.out.push(Coop.csKeyframe(d));
            Coop.log('shared cutscene', d.c, 'map', d.m, 'event', d.ev);
        }
        pkt.c = d.c;
        Coop.cs.out.push(pkt);
    };

    // Party order and local variables differ per machine; resolve them here.
    Coop.resolveLocalEscapes = function(text) {
        return String(text).replace(/\\V\[(\d+)\]/gi, function(all, n) {
            return G().localVariables.has(Number(n)) ? String($gameVariables.value(Number(n))) : all;
        }).replace(/\\P\[(\d+)\]/gi, function(all, n) {
            var actor = $gameParty.members()[Number(n) - 1];
            return actor ? actor.name() : '';
        });
    };

    Coop.csSendMessage = function(d) {
        var g = Object.assign({}, $gameMessage);
        delete g._choiceCallback;
        delete g._coopChoice;
        g._texts = g._texts.map(Coop.resolveLocalEscapes);
        var mid = ++d.mid;
        $gameMessage._coopMid = mid;
        $gameMessage._coopCsC = d.c;
        if ($gameMessage._coopChoice && $gameMessage._coopChoice.cs) $gameMessage._coopChoice.seq = mid;
        var pkt = { k: 'msg', mid: mid, g: JsonEx.stringify(g) };
        d.lastMsg = pkt;
        d.pageCount = 0;
        Coop.csEmit(d, pkt);
    };

    Coop.csKeyframe = function(d) {
        return {
            k: 'key',
            scr: JsonEx.stringify($gameScreen),
            cam: [$gameMap._displayX, $gameMap._displayY],
            bgm: AudioManager.saveBgm(),
            bgs: AudioManager.saveBgs(),
            msg: $gameMessage.isBusy() && $gameMessage._coopCsC === d.c ? d.lastMsg : null
        };
    };

    Coop.csSendCamera = function() {
        var d = Coop.cs.dir;
        if (!d || !d.sent) return;
        var key = $gameMap._displayX.toFixed(2) + ',' + $gameMap._displayY.toFixed(2);
        if (key !== d.lastCam && Coop.frame % 2 === 0) {
            d.lastCam = key;
            Coop.csEmit(d, { k: 'cam', x: $gameMap._displayX, y: $gameMap._displayY });
        }
        if (Graphics.frameCount - d.camAt >= 180) {
            d.camAt = Graphics.frameCount;
            Coop.csEmit(d, Coop.csKeyframe(d));
        }
    };

    //--- message window: pages and closing follow the director ----------------

    var _Message_clear = Game_Message.prototype.clear;
    Game_Message.prototype.clear = function() {
        _Message_clear.call(this);
        this._coopMid = 0;
        this._coopCsC = null;
        this._coopMirror = 0;
    };

    var _WM_updateInput = Window_Message.prototype.updateInput;
    Window_Message.prototype.updateInput = function() {
        var wasPaused = this.pause;
        var result = _WM_updateInput.call(this);
        var d = Coop.cs.dir;
        if (d && wasPaused && !this.pause && $gameMessage._coopMid && $gameMessage._coopCsC === d.c) {
            Coop.csEmit(d, { k: 'page', mid: $gameMessage._coopMid, n: ++d.pageCount });
        }
        return result;
    };

    var _WM_terminateMessage = Window_Message.prototype.terminateMessage;
    Window_Message.prototype.terminateMessage = function() {
        var d = Coop.cs.dir, mid = $gameMessage._coopMid;
        if (d && mid && $gameMessage._coopCsC === d.c) Coop.csEmit(d, { k: 'mend', mid: mid });
        _WM_terminateMessage.call(this);
    };

    var _WM_startMessage = Window_Message.prototype.startMessage;
    Window_Message.prototype.startMessage = function() {
        this._coopPages = 0;
        _WM_startMessage.call(this);
    };

    var _WM_isTriggered = Window_Message.prototype.isTriggered;
    Window_Message.prototype.isTriggered = function() {
        var mid = $gameMessage._coopMirror, f = Coop.cs.follow;
        if (!mid || !f) return _WM_isTriggered.call(this);
        var behind = (f.pages[mid] || 0) > (this._coopPages || 0);
        // Typing fast-forward also asks isTriggered; don't spend a page on it.
        if (!this.pause) return behind;
        if (behind) {
            this._coopPages = (this._coopPages || 0) + 1;
            return true;
        }
        return false;
    };

    var _WM_update = Window_Message.prototype.update;
    Window_Message.prototype.update = function() {
        var mid = $gameMessage._coopMirror, f = Coop.cs.follow;
        if (mid && (!f || f.ended[mid]) && !Coop.isChoiceLocked()) {
            this._textState = null;
            this.pause = false;
            if (this._choiceWindow.isOpen()) {
                this._choiceWindow.deactivate();
                this._choiceWindow.close();
            }
            this.terminateMessage();
        }
        _WM_update.call(this);
    };

    //--- follower ------------------------------------------------------------

    Coop.csReceive = function(batch) {
        batch.l.forEach(function(p) {
            var cs = Coop.cs;
            if (p.k === 'begin') {
                cs.known[p.dir] = p;
                if (Coop.csShouldJoin(p)) Coop.csStartFollowing(p);
                return;
            }
            if (p.k === 'end' || p.k === 'xfer') {
                Object.keys(cs.known).forEach(function(id) {
                    if (cs.known[id].c !== p.c) return;
                    if (p.k === 'end') delete cs.known[id];
                    else cs.known[id].m = p.m;
                });
            }
            if (p.k === 'csync') {
                if (cs.dir && cs.dir.c === p.c) cs.out.push(Object.assign(Coop.csKeyframe(cs.dir), { c: p.c, to: p.from }));
                return;
            }
            var f = cs.follow;
            if (!f || f.c !== p.c || (p.to && p.to !== Coop.myId)) return;
            f.lastRecv = Graphics.frameCount;
            if (p.k === 'hb') return;
            if (p.k === 'page') { f.pages[p.mid] = p.n; return; }
            if (p.k === 'choice') { f.choices[p.mid] = p.n; return; }
            if (p.k === 'cam') { f.cam = [p.x, p.y]; return; }
            cs.queue.push(p);
        });
    };

    Coop.csShouldJoin = function(p) {
        if (!Coop.ready && Coop.role === 'guest') return false;
        if (Coop.cs.dir && Coop.cs.dir.sent && Coop.cs.dir.m === p.m) return false;   // both started: no sharing
        if (Coop.cs.follow && Coop.cs.follow.c !== p.c && !Coop.cs.follow.graceUntil) return false;
        if (!$gameMap || $gameMap.mapId() !== p.m || $gamePlayer.isTransferring() || Coop.battle) return false;
        var st = Coop.sceneState();
        if (st !== 'map' && st !== 'menu') return false;
        if (p.src === 'auto') return true;
        return Math.abs($gamePlayer.x - p.x) <= 14 && Math.abs($gamePlayer.y - p.y) <= 9;
    };

    Coop.csStartFollowing = function(p) {
        var prev = Coop.cs.follow;
        Coop.cs.follow = {
            c: p.c, dir: p.dir, m: p.m, ev: p.ev, pages: {}, ended: {}, choices: {}, lastMid: 0,
            lastRecv: Graphics.frameCount, graceUntil: 0, awaitXfer: false, cam: null,
            wasTransparent: prev ? prev.wasTransparent : $gamePlayer.isTransparent(),
            followersVisible: prev ? prev.followersVisible : $gamePlayer.followers().isVisible()
        };
        Coop.cs.queue = [];
        Coop.cs.camReturn = 0;
        if (SceneManager._scene instanceof Scene_MenuBase) SceneManager.goto(Scene_Map);
        Coop.log('watching cutscene', p.c);
    };

    Coop.csStopFollowing = function(worldGone) {
        var f = Coop.cs.follow;
        if (!f) return;
        Coop.cs.follow = null;
        Coop.cs.queue = [];
        if ($gamePlayer && !worldGone) {
            $gamePlayer.setTransparent(!!f.wasTransparent || Coop.spectating);
            if (f.followersVisible) $gamePlayer.showFollowers();
            else $gamePlayer.hideFollowers();
            $gamePlayer.refresh();
        }
        Coop.cs.camReturn = 30;
        Coop.log('cutscene over', f.c);
    };

    Coop.csLateJoin = function() {
        if (!Coop.connected() || Coop.cs.follow) return;
        var mapId = $gameMap.mapId();
        Object.keys(Coop.cs.known).forEach(function(id) {
            var k = Coop.cs.known[id];
            if (Coop.cs.follow || k.m !== mapId || id === Coop.myId || !Coop.isPlayerOnline(id)) return;
            Coop.csStartFollowing(k);
            Coop.cs.out.push({ k: 'csync', c: k.c, from: Coop.myId });
        });
    };

    Coop.csPump = function() {
        var f = Coop.cs.follow;
        if (!f) return;
        if (!Coop.isPlayerOnline(f.dir) || Graphics.frameCount - f.lastRecv > 600) {
            delete Coop.cs.known[f.dir];
            return Coop.csStopFollowing();
        }
        if (f.graceUntil && Graphics.frameCount >= f.graceUntil) return Coop.csStopFollowing();
        if (Coop.battle || SceneManager.isSceneChanging() || !(SceneManager._scene instanceof Scene_Map)) return;
        if (f.awaitXfer) {
            if ($gamePlayer.isTransferring() || $gameMap.mapId() !== f.m) return;
            f.awaitXfer = false;
        }
        var q = Coop.cs.queue;
        while (q.length) {
            var p = q[0];
            if (p.k === 'msg' && $gameMessage.isBusy()) {
                if (!$gameMessage._coopMirror) {
                    if (q.length < 40) break;    // own dialog still open
                    return Coop.csStopFollowing();    // too far behind: stop watching
                }
                if (!f.ended[$gameMessage._coopMirror] && q.length < 40) break;
                $gameMessage.clear();
            }
            q.shift();
            Coop.csApply(p, f);
            if (p.k === 'xfer' || p.k === 'end') break;
        }
    };

    Coop.csApply = function(p, f) {
        switch (p.k) {
        case 'msg':
            if (p.mid <= f.lastMid) return;
            f.lastMid = p.mid;
            var g = JsonEx.parse(p.g);
            $gameMessage.clear();
            Object.assign($gameMessage, g);
            $gameMessage._choiceCallback = null;
            $gameMessage._numInputVariableId = 0;
            $gameMessage._itemChoiceVariableId = 0;
            $gameMessage._coopMirror = p.mid;
            $gameMessage._coopChoice = g._choices && g._choices.length ? { seq: p.mid, chooser: f.dir, cs: true } : null;
            break;
        case 'mend':
            f.ended[p.mid] = true;
            break;
        case 'cmd':
            Coop.csRun(p, f);
            break;
        case 'xfer':
            f.m = p.m;
            if (!Coop.spectating) {
                $gamePlayer.reserveTransfer(p.m, p.x, p.y, p.d, p.f);
                f.awaitXfer = true;
            }
            break;
        case 'key':
            Coop.csApplyKeyframe(p, f);
            break;
        case 'end':
            f.graceUntil = Graphics.frameCount + 15;    // a back-to-back scene keeps the lock
            break;
        }
    };

    Coop.csRun = function(p, f) {
        // Packets come from the network: only whitelisted presentation commands.
        if (!Array.isArray(p.p) || !Coop.isReplayableCommand(p.code, p.p)) {
            Coop.log('cs replay refused', p.code);
            return;
        }
        var it = Coop.csInterp || (Coop.csInterp = new Game_Interpreter());
        it.clear();
        it._mapId = $gameMap.mapId();
        it._eventId = p.ev || 0;
        it._list = [{ code: p.code, indent: 0, parameters: p.p }, { code: 0, indent: 0, parameters: [] }];
        it._params = p.p;
        var prev = Coop.ctx;
        Coop.ctx = 'mirror';
        try {
            if ((p.code === 212 || p.code === 213) && p.p[0] === 'P') {
                var peer = Coop.peers.get(f.dir);
                if (peer && p.code === 212) peer.requestAnimation(p.p[1]);
                if (peer && p.code === 213) peer.requestBalloon(p.p[1]);
            } else if (p.code === 221) {
                $gameScreen.startFadeOut(it.fadeSpeed());
            } else if (p.code === 222) {
                $gameScreen.startFadeIn(it.fadeSpeed());
            } else if (p.code === 355) {
                new Function(p.p[0]).call(it);
            } else if (typeof it['command' + p.code] === 'function') {
                it['command' + p.code]();
            }
        } catch (e) {
            Coop.log('cs replay error', p.code, e.message);
        } finally {
            Coop.ctx = prev;
            it.clear();
        }
    };

    Coop.csApplyKeyframe = function(p, f) {
        var scr = JsonEx.parse(p.scr);
        var local = G().localPictures || [];
        var mine = local.map(function(id) { return $gameScreen._pictures[id]; });
        Object.keys(scr).forEach(function(k) { $gameScreen[k] = scr[k]; });
        local.forEach(function(id, i) { $gameScreen._pictures[id] = mine[i]; });
        if (p.cam) f.cam = p.cam;
        var bgm = AudioManager._currentBgm;
        if (p.bgm && p.bgm.name && (!bgm || bgm.name !== p.bgm.name)) AudioManager.replayBgm(p.bgm);
        if (p.msg && p.msg.mid > f.lastMid) Coop.cs.queue.unshift(p.msg);
    };

    // The follower's camera eases toward the director's view, then back.
    var _Player_updateScroll = Game_Player.prototype.updateScroll;
    Game_Player.prototype.updateScroll = function(lastX, lastY) {
        var f = Coop.cs.follow;
        if (f && f.cam && Coop.connected()) {
            Coop.csEaseCamera(f.cam[0], f.cam[1]);
            return;
        }
        if (Coop.cs.camReturn > 0) {
            Coop.cs.camReturn--;
            Coop.csEaseCamera(this._realX - this.centerX(), this._realY - this.centerY());
            if (Coop.cs.camReturn > 0) return;
            this.center(this._realX, this._realY);
        }
        _Player_updateScroll.call(this, lastX, lastY);
    };

    Coop.csEaseCamera = function(tx, ty) {
        var dx = tx - $gameMap._displayX, dy = ty - $gameMap._displayY;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) $gameMap.setDisplayPos(tx, ty);
        else $gameMap.setDisplayPos($gameMap._displayX + dx / 4, $gameMap._displayY + dy / 4);
    };

    // Menus, hotkeys, encounters and touch events stay shut while watching.
    var _Map_isEventRunning = Game_Map.prototype.isEventRunning;
    Game_Map.prototype.isEventRunning = function() {
        return _Map_isEventRunning.call(this) || Coop.csFollowing();
    };

    // Autorun common events on shared switches run on the map owner only;
    // otherwise both machines apply their effects (CE 296, 536).
    var _Map_setupAutorunCommonEvent = Game_Map.prototype.setupAutorunCommonEvent;
    Game_Map.prototype.setupAutorunCommonEvent = function() {
        if (!Coop.connected() || !Coop.isMapFollower()) {
            Coop.csAutorunCE = true;
            try {
                return _Map_setupAutorunCommonEvent.call(this);
            } finally {
                Coop.csAutorunCE = false;
            }
        }
        for (var i = 0; i < $dataCommonEvents.length; i++) {
            var event = $dataCommonEvents[i];
            if (event && event.trigger === 1 && G().localSwitches.has(event.switchId) &&
                    $gameSwitches.value(event.switchId)) {
                this._interpreter.setup(event.list);
                return true;
            }
        }
        return false;
    };

    //=========================================================================
    // Spectator mode
    //=========================================================================

    Coop.enterSpectator = function() {
        if (Coop.spectating) return;
        Coop.spectating = true;
        Coop.specTarget = null;
        $gamePlayer.setTransparent(true);
        $gamePlayer.refresh();
        Coop.ui.toast('Ваши персонажи погибли. Режим наблюдения.');
        Coop.log('spectator on');
    };

    Coop.exitSpectator = function() {
        if (!Coop.spectating) return;
        Coop.spectating = false;
        if ($gamePlayer) {
            $gamePlayer.setTransparent(false);
            $gamePlayer.refresh();
        }
        Coop.ui.toast('Вы снова в игре!');
        Coop.log('spectator off');
    };

    Coop.updateFollowerVisibility = function() {
        if (Coop.spectating || Coop.cs.follow || Coop.cs.camReturn > 0 || !$gamePlayer.isTransparent() || !Coop.isMapFollower() ||
                $gameMap.isEventRunning() || $gamePlayer.isTransferring()) {
            Coop.hiddenIdleFrames = 0;
            return;
        }
        if (++Coop.hiddenIdleFrames === 90) {
            Coop.log('player stayed hidden after a skipped cutscene; showing');
            $gamePlayer.setTransparent(false);
        }
    };

    Coop.updateSpectator = function() {
        var alive = Coop.hasAliveCharacter(Coop.myId);
        if (!Coop.spectating) {
            if (!alive && Coop.someoneElseAlive()) Coop.enterSpectator();
            return;
        }
        if (alive) return Coop.exitSpectator();
        var peer = Coop.peers.get(Coop.specTarget);
        if (!peer || !Coop.hasAliveCharacter(Coop.specTarget)) {
            var target = Coop.players.find(function(p) {
                return p.id !== Coop.myId && Coop.hasAliveCharacter(p.id);
            });
            Coop.specTarget = target ? target.id : null;
            peer = target && Coop.peers.get(target.id);
        }
        if (!peer || !peer.mapId || $gamePlayer.isTransferring()) return;
        if (peer.mapId !== $gameMap.mapId()) {
            $gamePlayer.reserveTransfer(peer.mapId, peer._x, peer._y, peer.direction(), 2);
            return;
        }
        $gamePlayer._x = peer._x;
        $gamePlayer._y = peer._y;
        $gamePlayer._realX = peer._realX;
        $gamePlayer._realY = peer._realY;
        $gamePlayer.center($gamePlayer._realX, $gamePlayer._realY);
    };

    var _Player_canMove = Game_Player.prototype.canMove;
    Game_Player.prototype.canMove = function() {
        if (Coop.spectating || Coop.csFollowing()) return false;
        if (Coop.intro && Coop.intro.phase === 'handoff') return false;
        return _Player_canMove.call(this);
    };

    var _Event_start = Game_Event.prototype.start;
    Game_Event.prototype.start = function() {
        if (Coop.spectating || Coop.csFollowing()) return;
        _Event_start.call(this);
    };

    // Game over while a partner still lives: become a spectator instead.
    // In battle a game over with every player still standing is a story
    // ending and applies to everyone.
    Coop.shouldInterceptGameOver = function() {
        if (!Coop.connected()) return false;
        if (!Coop.battle) return Coop.someoneElseAlive();
        var standing = Coop.players.filter(function(p) { return Coop.hasAliveCharacter(p.id); });
        return standing.length > 0 && standing.length < Coop.players.length;
    };

    var _SceneManager_goto = SceneManager.goto;
    SceneManager.goto = function(sceneClass) {
        if (sceneClass === Scene_Gameover && Coop.shouldInterceptGameOver()) {
            Coop.log('game over intercepted', Coop.battle ? '(battle)' : '(map)');
            $gameScreen.startFadeIn(30);
            $gameScreen.startTint([0, 0, 0, 0], 30);
            // In battle both machines run the same troop event, so the actual
            // deaths decide who spectates. On the map only the victim runs it.
            if (!Coop.battle) {
                $gameParty.members().forEach(function(a) {
                    if (Coop.isMine(a.actorId())) a.addState(a.deathStateId());
                });
                Coop.enterSpectator();
            }
            return;
        }
        _SceneManager_goto.call(this, sceneClass);
    };

    //=========================================================================
    // Battles: shared start, seeded RNG, per-turn input barrier on the host
    //=========================================================================

    function makeRng(seed) {
        var rng = { state: seed >>> 0 };
        rng.next = function() {
            rng.state = (rng.state + 0x6D2B79F5) >>> 0;
            var t = rng.state;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        return rng;
    }

    var nativeRandom = Math.random;

    Coop.withRng = function(fn, self, args) {
        if (!Coop.battle || !Coop.rng) return fn.apply(self, args);
        var prev = Math.random;
        Math.random = Coop.rng.next;
        try {
            return fn.apply(self, args);
        } finally {
            Math.random = prev;
        }
    };

    Coop.battleOrder = function() {
        var ids = $gameParty._actors;
        var mains = [];
        Coop.players.forEach(function(p) {
            var main = p.id === 'host' ? Coop.hostMainActor() : p.actorId;
            if (ids.indexOf(main) >= 0 && mains.indexOf(main) < 0) mains.push(main);
        });
        return mains.concat(ids.filter(function(id) { return mains.indexOf(id) < 0; }));
    };

    Coop.hostCreateBattle = function(troopId, canEscape, canLose, initiator, reqId) {
        if (Coop.battle || Coop.pendingBattle) return null;
        var participants = ['host'];
        Coop.peers.forEach(function(peer, id) {
            if (peer.state === 'map' || peer.state === 'menu') participants.push(id);
        });
        var b = {
            t: 'bstart', bid: Date.now() % 1000000000, troopId: troopId, canEscape: canEscape,
            canLose: canLose, seed: Math.floor(nativeRandom() * 4294967296), initiator: initiator,
            reqId: reqId, participants: participants, order: Coop.battleOrder()
        };
        Coop.host.broadcast(b, null);
        Coop.log('battle start', troopId, 'by', initiator, participants);
        return b;
    };

    Coop.hostOnBattleRequest = function(link, m) {
        var b = Coop.hostCreateBattle(m.troopId, m.canEscape, m.canLose, link.id, m.reqId);
        if (!b) return link.send({ t: 'bdeny', reqId: m.reqId });
        Coop.pendingBattle = b;
    };

    Coop.onBattleStart = function(b) {
        if (b.participants.indexOf(Coop.myId) < 0) return;
        var interp = b.initiator === Coop.myId ? Coop.battleReqs[b.reqId] : null;
        delete Coop.battleReqs[b.reqId];
        if (interp) interp._coopBattle = b;
        else Coop.pendingBattle = b;
    };

    Coop.onBattleDeny = function(m) {
        var interp = Coop.battleReqs[m.reqId];
        delete Coop.battleReqs[m.reqId];
        if (interp) {
            interp._coopBattleReq = null;
            interp._coopRetryAt = Graphics.frameCount + 30;
        }
    };

    Coop.requestBattle = function(interp, troopId, canEscape, canLose) {
        if (Coop.role === 'host') {
            var b = Coop.hostCreateBattle(troopId, canEscape, canLose, 'host', 0);
            if (b) interp._coopBattle = b;
            return !!b;
        }
        var reqId = ++Coop.reqCounter;
        Coop.battleReqs[reqId] = interp;
        Coop.send({ t: 'breq', reqId: reqId, troopId: troopId, canEscape: canEscape, canLose: canLose });
        return true;
    };

    Coop.beginLocalBattle = function(b) {
        Coop.flushOutgoing();
        Coop.battle = {
            bid: b.bid, initiator: b.initiator, participants: b.participants.slice(),
            seq: 0, choiceSeq: 0, inputs: {}, goes: {}, choices: {}, waiting: false,
            sent: {}, released: {}, lastGo: 0, waitFrames: 0, missing: null,
            going: false, savedOrder: $gameParty._actors.slice(), endNoticeAt: 0
        };
        Coop.rng = makeRng(b.seed);
        BattleManager._coopWaiting = false;
        // A dialog open on the map would break the battle's message window;
        // park it until the battle is over.
        if ($gameMessage.isBusy()) {
            Coop.battle.parkedMessage = $gameMessage;
            $gameMessage = new Game_Message();
        }
        var early = Coop.early.filter(function(m) { return m.bid === b.bid; });
        Coop.early = [];
        early.forEach(function(m) {
            if (m.t === 'binput') Coop.hostReceiveInput(m.pid, m);
            else if (m.t === 'bchoice') Coop.onBattleChoice(m);
        });
        var present = $gameParty._actors;
        $gameParty._actors = b.order.filter(function(id) { return present.indexOf(id) >= 0; })
            .concat(present.filter(function(id) { return b.order.indexOf(id) < 0; }));
    };

    Coop.endLocalBattle = function() {
        var b = Coop.battle;
        if (!b) return;
        Coop.log('battle end', b.bid);
        Coop.battle = null;
        Coop.rng = null;
        BattleManager._coopWaiting = false;
        // Restored once the map has rebuilt its message windows.
        if (b.parkedMessage) Coop.parkedMessage = b.parkedMessage;
        if (Coop.role === 'host') {
            Coop.host.broadcast({ t: 'bend', bid: b.bid }, null);
            Coop.syncCachesSilently();
            Coop.sendAllActors();
            Coop.partyCache = '';
        } else {
            Coop.send({ t: 'bdone', bid: b.bid });
            Coop.syncCachesSilently();
        }
        Coop.reorderParty();
        var deferred = Coop.deferred;
        Coop.deferred = [];
        deferred.forEach(function(m) { Coop.guest.handle(m); });
    };

    Coop.tryStartPendingBattle = function() {
        var b = Coop.pendingBattle;
        if (!b || SceneManager.isSceneChanging()) return;
        var scene = SceneManager._scene;
        if (scene instanceof Scene_Battle) return;
        if (!(scene instanceof Scene_Map || scene instanceof Scene_MenuBase)) {
            Coop.pendingBattle = null;
            Coop.log('cannot join battle from', scene.constructor.name);
            // Without the host there is nobody to run the turns; call it off.
            if (Coop.role === 'host') Coop.host.broadcast({ t: 'bend', bid: b.bid }, null);
            else Coop.send({ t: 'bleave', bid: b.bid });
            return;
        }
        if (scene instanceof Scene_Map && $gamePlayer.isTransferring()) return;
        Coop.pendingBattle = null;
        Coop.beginLocalBattle(b);
        BattleManager.setup(b.troopId, b.canEscape, b.canLose);
        SceneManager.push(Scene_Battle);
    };

    var _command301 = Game_Interpreter.prototype.command301;
    Game_Interpreter.prototype.command301 = function() {
        if (!Coop.connected() || $gameParty.inBattle()) return _command301.call(this);
        if (this._coopBattle) {
            var b = this._coopBattle;
            this._coopBattle = null;
            this._coopBattleReq = null;
            Coop.beginLocalBattle(b);
            BattleManager.setup(b.troopId, b.canEscape, b.canLose);
            BattleManager.setEventCallback(function(n) {
                this._branch[this._indent] = n;
            }.bind(this));
            $gamePlayer.makeEncounterCount();
            SceneManager.push(Scene_Battle);
            return true;
        }
        if (!this._coopBattleReq) {
            if (this._coopRetryAt && Graphics.frameCount < this._coopRetryAt) return false;
            var p = this._params;
            var troopId = p[0] === 0 ? p[1] : p[0] === 1 ? $gameVariables.value(p[1]) : $gamePlayer.makeEncounterTroopId();
            if (!$dataTroops[troopId]) return true;
            this._coopBattleReq = true;
            Coop.requestBattle(this, troopId, p[2], p[3]);
            if (this._coopBattle) return this.command301();
        }
        return false;
    };

    var _executeEncounter = Game_Player.prototype.executeEncounter;
    Game_Player.prototype.executeEncounter = function() {
        if (!Coop.connected()) return _executeEncounter.call(this);
        if (!$gameMap.isEventRunning() && this._encounterCount <= 0) {
            this.makeEncounterCount();
            var troopId = this.makeEncounterTroopId();
            if ($dataTroops[troopId]) {
                if (Coop.role === 'host') Coop.pendingBattle = Coop.hostCreateBattle(troopId, true, false, 'host', 0);
                else Coop.send({ t: 'breq', reqId: ++Coop.reqCounter, troopId: troopId, canEscape: true, canLose: false });
            }
        }
        return false;
    };

    // --- seeded logic ---------------------------------------------------

    ['update', 'startBattle', 'setup', 'processEscape'].forEach(function(name) {
        var original = BattleManager[name];
        BattleManager[name] = function() {
            return Coop.withRng(original, this, arguments);
        };
    });

    var _BM_update = BattleManager.update;
    BattleManager.update = function() {
        var b = Coop.battle;
        if (b && b.waiting && Coop.role === 'guest' && b.endNoticeAt &&
                Graphics.frameCount - b.endNoticeAt > 120) {
            Coop.log('host already ended battle, aborting local copy');
            b.endNoticeAt = 0;
            b.waiting = false;
            this._coopWaiting = false;
            this.abort();
            return;
        }
        if (b && b.waiting) {
            if (Coop.role === 'guest' && b.goes[b.seq]) Coop.applyGo(b.goes[b.seq]);
            else if (Coop.role === 'host') Coop.hostTryRelease();
            if (b.waiting) Coop.battleWaitTick();
            return;
        }
        _BM_update.call(this);
    };

    var _BM_isInputting = BattleManager.isInputting;
    BattleManager.isInputting = function() {
        if (this._coopWaiting) return false;
        return _BM_isInputting.call(this);
    };

    var _BM_startTurn = BattleManager.startTurn;
    BattleManager.startTurn = function() {
        if (Coop.battle && this._phase === 'input' && !Coop.battle.going) {
            Coop.battleBarrier(false);
            return;
        }
        return Coop.withRng(_BM_startTurn, this, arguments);
    };

    Coop.canLocallyInput = function(actor) {
        return actor && actor.canInput() && Coop.inputOwner(actor.actorId()) === Coop.myId;
    };

    var _BM_selectNextCommand = BattleManager.selectNextCommand;
    BattleManager.selectNextCommand = function() {
        if (!Coop.battle) return _BM_selectNextCommand.call(this);
        do {
            if (!this.actor() || !this.actor().selectNextCommand()) {
                this.changeActor(this._actorIndex + 1, 'waiting');
                if (this._actorIndex >= $gameParty.size()) {
                    this.startTurn();
                    break;
                }
            }
        } while (!Coop.canLocallyInput(this.actor()));
    };

    var _BM_selectPreviousCommand = BattleManager.selectPreviousCommand;
    BattleManager.selectPreviousCommand = function() {
        if (!Coop.battle) return _BM_selectPreviousCommand.call(this);
        do {
            if (!this.actor() || !this.actor().selectPreviousCommand()) {
                this.changeActor(this._actorIndex - 1, 'undecided');
                if (this._actorIndex < 0) return;
            }
        } while (!Coop.canLocallyInput(this.actor()));
    };

    var _commandEscape = Scene_Battle.prototype.commandEscape;
    Scene_Battle.prototype.commandEscape = function() {
        if (!Coop.battle) return _commandEscape.call(this);
        Coop.battleBarrier(true);
        this.changeInputWindow();
    };

    // If a turn message got lost or the turn counters slipped, both sides
    // would wait for each other forever. Keep nudging until the turn starts.
    Coop.battleWaitTick = function() {
        var b = Coop.battle;
        b.waitFrames++;
        if (b.waitFrames % 180 !== 0) return;
        if (Coop.role === 'guest') {
            Object.keys(b.sent).forEach(function(seq) {
                if (Number(seq) > b.lastGo) Coop.send(b.sent[seq]);
            });
            Coop.log('turn', b.seq, 'still waiting for host; resent inputs from turn', b.lastGo + 1);
        } else {
            Coop.log('turn', b.seq, 'still waiting for', Coop.battleMissing().join(','));
        }
    };

    Coop.battleMissing = function() {
        var b = Coop.battle;
        var inputs = b.inputs[b.seq] || {};
        return b.participants.filter(function(p) { return !inputs[p]; });
    };

    Coop.hostBroadcastWaiting = function() {
        var b = Coop.battle;
        var missing = b.waiting ? Coop.battleMissing() : [];
        var key = b.seq + ':' + missing.join(',');
        if (key === b.missingKey) return;
        b.missingKey = key;
        b.missing = missing;
        Coop.host.broadcast({ t: 'bwait', bid: b.bid, seq: b.seq, missing: missing }, null);
    };

    Coop.battleBarrier = function(escape) {
        var b = Coop.battle;
        b.seq++;
        b.waiting = true;
        BattleManager._coopWaiting = true;
        BattleManager.clearActor();
        var actions = {};
        $gameParty.members().forEach(function(actor) {
            if (Coop.inputOwner(actor.actorId()) === Coop.myId) {
                actions[actor.actorId()] = JsonEx.stringify(actor._actions);
            }
        });
        var input = { t: 'binput', bid: b.bid, seq: b.seq, actions: actions, escape: escape };
        b.waitFrames = 0;
        Coop.log('turn', b.seq, 'input sent', escape ? '(escape)' : '');
        if (Coop.role === 'host') {
            Coop.hostReceiveInput('host', input);
        } else {
            b.sent[b.seq] = input;
            b.missing = null;
            Coop.send(input);
        }
    };

    Coop.hostReceiveInput = function(pid, m) {
        var b = Coop.battle;
        if (!b || m.bid !== b.bid) {
            m.pid = pid;
            Coop.early.push(m);
            return;
        }
        if (m.seq < b.seq || (m.seq === b.seq && !b.waiting && b.released[m.seq])) {
            var go = b.released[m.seq];
            var link = Coop.host.linkById(pid);
            if (go && link) {
                Coop.log('turn', m.seq, 'already started; resending to', pid);
                link.send(go);
            }
            return;
        }
        (b.inputs[m.seq] || (b.inputs[m.seq] = {}))[pid] = m;
        Coop.hostTryRelease();
        if (Coop.battle && Coop.battle.waiting) Coop.hostBroadcastWaiting();
    };

    Coop.battleRemoveParticipant = function(pid) {
        var b = Coop.battle;
        if (!b) return;
        b.participants = b.participants.filter(function(p) { return p !== pid; });
        if (Coop.role === 'host') Coop.hostTryRelease();
    };

    Coop.hostTryRelease = function() {
        var b = Coop.battle;
        if (!b || !b.waiting) return;
        var inputs = b.inputs[b.seq] || {};
        var complete = b.participants.every(function(p) { return inputs[p]; });
        if (!complete) {
            Coop.hostBroadcastWaiting();
            return;
        }
        var escape = false;
        Object.keys(inputs).forEach(function(pid) {
            var m = inputs[pid];
            escape = escape || m.escape;
            if (pid === 'host') return;
            Object.keys(m.actions).forEach(function(id) {
                var actor = $gameActors.actor(Number(id));
                if (actor) actor._actions = JsonEx.parse(m.actions[id]);
            });
        });
        delete b.inputs[b.seq];
        var go = { t: 'bgo', bid: b.bid, seq: b.seq, escape: escape, state: Coop.captureBattleState(),
            rng: Coop.rng.state, sum: Coop.battleSummary() };
        b.released[b.seq] = go;
        delete b.released[b.seq - 3];
        Coop.log('turn', b.seq, 'started');
        Coop.host.broadcast(go, null);
        Coop.releaseTurn(escape);
    };

    Coop.onBattleGo = function(m) {
        var b = Coop.battle;
        if (b && m.bid === b.bid && m.seq > b.lastGo) b.goes[m.seq] = m;
    };

    Coop.onBattleWait = function(m) {
        var b = Coop.battle;
        if (b && m.bid === b.bid && m.seq === b.seq) b.missing = m.missing;
    };

    Coop.applyGo = function(go) {
        var b = Coop.battle;
        delete b.goes[go.seq];
        b.lastGo = go.seq;
        Object.keys(b.sent).forEach(function(seq) {
            if (Number(seq) <= go.seq) delete b.sent[seq];
        });
        var mine = Coop.battleSummary();
        if (mine !== go.sum || Coop.rng.state !== go.rng) {
            Coop.log('battle drift corrected at turn', go.seq, 'local', mine, 'host', go.sum);
        } else {
            Coop.log('battle in sync at turn', go.seq);
        }
        Coop.applyBattleState(go.state);
        Coop.rng.state = go.rng;
        Coop.releaseTurn(go.escape);
    };

    Coop.releaseTurn = function(escape) {
        var b = Coop.battle;
        b.waiting = false;
        BattleManager._coopWaiting = false;
        b.going = true;
        try {
            if (escape) {
                Coop.log('escape attempt: ratio', BattleManager._escapeRatio, 'rng', Coop.rng.state,
                    'party', $gameParty._actors.join(','), 'agi', $gameParty.agility(), $gameTroop.agility());
                var ok = BattleManager.processEscape();
                Coop.log('escape result', ok);
            } else {
                BattleManager.startTurn();
            }
        } finally {
            b.going = false;
        }
    };

    function pickBattler(battler, withActions) {
        var out = {};
        Object.keys(battler).forEach(function(k) {
            if (!BATTLER_SKIP_KEYS.has(k) && isSerializable(battler[k])) out[k] = battler[k];
        });
        if (withActions) out._actions = battler._actions;
        return out;
    }

    Coop.battleSummary = function() {
        var f = function(b) { return [b.hp, b.mp, b._states.join('.')].join('/'); };
        return $gameParty.members().map(f).concat($gameTroop.members().map(f)).join(' ') +
            ' t' + $gameTroop._turnCount;
    };

    Coop.captureBattleState = function() {
        return JsonEx.stringify({
            actors: $gameParty.members().map(function(a) { return [a.actorId(), pickBattler(a, true)]; }),
            enemies: $gameTroop.members().map(function(e) { return pickBattler(e, true); }),
            turn: $gameTroop._turnCount,
            ex: window.Galv && Galv.EXTURN ? Galv.EXTURN.active : null,
            exBattlers: BattleManager._exBattlers || null
        });
    };

    Coop.applyBattleState = function(json) {
        var s = JsonEx.parse(json);
        s.actors.forEach(function(entry) {
            var actor = $gameActors.actor(entry[0]);
            if (actor) Object.keys(entry[1]).forEach(function(k) { actor[k] = entry[1][k]; });
        });
        var enemies = $gameTroop.members();
        s.enemies.forEach(function(data, i) {
            if (enemies[i]) Object.keys(data).forEach(function(k) { enemies[i][k] = data[k]; });
        });
        $gameTroop._turnCount = s.turn;
        if (window.Galv && Galv.EXTURN) Galv.EXTURN.active = s.ex;
        if (s.exBattlers) BattleManager._exBattlers = s.exBattlers;
        BattleManager.refreshStatus();
    };

    Coop.onBattleEndNotice = function(m) {
        var b = Coop.battle;
        if (b && b.bid === m.bid) b.endNoticeAt = Graphics.frameCount;
    };

    var _Battle_terminate = Scene_Battle.prototype.terminate;
    Scene_Battle.prototype.terminate = function() {
        _Battle_terminate.call(this);
        Coop.endLocalBattle();
    };

    // --- choices inside battle are made by one player --------------------

    Coop.battleChooser = function() {
        var b = Coop.battle;
        var s = BattleManager._subject;
        if (s && s.isActor && s.isActor()) return Coop.inputOwner(s.actorId());
        return b.participants.indexOf(b.initiator) >= 0 ? b.initiator : 'host';
    };

    var _setupChoices = Game_Interpreter.prototype.setupChoices;
    Game_Interpreter.prototype.setupChoices = function(params) {
        _setupChoices.call(this, params);
        if (Coop.battle && $gameParty.inBattle()) {
            Coop.battle.choiceSeq++;
            $gameMessage._coopChoice = { seq: Coop.battle.choiceSeq, chooser: Coop.battleChooser() };
        } else if (this._coopCs) {
            $gameMessage._coopChoice = { seq: 0, chooser: Coop.myId, cs: true };
        }
    };

    var _Message_onChoice = Game_Message.prototype.onChoice;
    Game_Message.prototype.onChoice = function(n) {
        var c = this._coopChoice;
        this._coopChoice = null;
        if (c && c.cs) {
            if (c.chooser === Coop.myId && Coop.cs.dir) Coop.csEmit(Coop.cs.dir, { k: 'choice', mid: this._coopMid, n: n });
        } else if (c && Coop.battle && c.chooser === Coop.myId) {
            Coop.send({ t: 'bchoice', bid: Coop.battle.bid, seq: c.seq, n: n });
        }
        _Message_onChoice.call(this, n);
    };

    Coop.onBattleChoice = function(m) {
        var b = Coop.battle;
        if (b && b.bid === m.bid) b.choices[m.seq] = m.n;
        else Coop.early.push(m);
    };

    Coop.isChoiceLocked = function() {
        var c = $gameMessage && $gameMessage._coopChoice;
        return !!(c && c.chooser !== Coop.myId && (c.cs ? !!Coop.cs.follow : !!Coop.battle));
    };

    var _ChoiceList_update = Window_ChoiceList.prototype.update;
    Window_ChoiceList.prototype.update = function() {
        if (Coop.isChoiceLocked() && this.isOpen()) {
            Window_Base.prototype.update.call(this);
            var c = $gameMessage._coopChoice;
            var store = c.cs ? Coop.cs.follow.choices : Coop.battle.choices;
            var n = store[c.seq];
            if (n !== undefined) {
                delete store[c.seq];
                if (n >= 0 && n < this.maxItems()) this.select(n);
                // Same as a real OK press: the choice window must let go of
                // input, or the next message never advances.
                this.deactivate();
                $gameMessage.onChoice(n);
                this._messageWindow.terminateMessage();
                this.close();
            }
            return;
        }
        _ChoiceList_update.call(this);
    };

    // --- waiting indicator ------------------------------------------------

    var _Battle_createDisplayObjects = Scene_Battle.prototype.createDisplayObjects;
    Scene_Battle.prototype.createDisplayObjects = function() {
        _Battle_createDisplayObjects.call(this);
        var bitmap = new Bitmap(Graphics.boxWidth, 32);
        bitmap.fontSize = 20;
        bitmap.outlineWidth = 4;
        this._coopWaitSprite = new Sprite(bitmap);
        this._coopWaitText = '';
        this._coopWaitSprite.y = 8;
        this._coopWaitSprite.visible = false;
        this.addChild(this._coopWaitSprite);
    };

    var _Battle_update = Scene_Battle.prototype.update;
    Scene_Battle.prototype.update = function() {
        _Battle_update.call(this);
        if (this._coopWaitSprite) {
            var text = Coop.battleWaitText();
            if (text !== this._coopWaitText) {
                this._coopWaitText = text;
                var bitmap = this._coopWaitSprite.bitmap;
                bitmap.clear();
                bitmap.drawText(text, 0, 0, bitmap.width, 32, 'center');
            }
            this._coopWaitSprite.visible = !!text;
            if (text) this._coopWaitSprite.opacity = 160 + 95 * Math.sin(Graphics.frameCount / 15);
        }
    };

    Coop.battleWaitText = function() {
        var b = Coop.battle;
        if (!b) return '';
        if (Coop.isChoiceLocked()) return 'Выбирает: ' + Coop.playerName($gameMessage._coopChoice.chooser) + '…';
        if (!b.waiting) return '';
        var missing = Coop.role === 'host' ? Coop.battleMissing() : b.missing;
        if (!missing) return 'Ждём напарника…';
        missing = missing.filter(function(p) { return p !== Coop.myId; });
        if (!missing.length) return 'Начинаем ход…';
        return 'Ждём: ' + missing.map(Coop.playerName).join(', ') + '…';
    };

    //=========================================================================
    // Saving / loading rules
    //=========================================================================

    var _saveGame = DataManager.saveGame;
    DataManager.saveGame = function(savefileId) {
        if (Coop.role === 'guest') {
            Coop.ui.toast('Сохраняет только хост');
            return false;
        }
        return _saveGame.call(this, savefileId);
    };

    var _loadGame = DataManager.loadGame;
    DataManager.loadGame = function(savefileId) {
        if (Coop.role === 'guest') {
            Coop.ui.toast('В кооперативе мир загружает хост');
            return false;
        }
        var ok = _loadGame.call(this, savefileId);
        if (ok) {
            Coop.gameActive = true;
            Coop.csReset();
        }
        if (ok && Coop.role === 'host') {
            Coop.host.worldReset = true;
            Coop.owners = Coop.host.data()._coopOwners;
        }
        return ok;
    };

    // "Save your character history?" inside the prologue: the guest never saves.
    var _cmd352 = Game_Interpreter.prototype.command352;
    Game_Interpreter.prototype.command352 = function() {
        if (Coop.role === 'guest') {
            Coop.ui.toast('Сохраняет только хост');
            return true;
        }
        return _cmd352.call(this);
    };

    // The pre-title map also runs setupNewGame, so a real new game is marked
    // from the title command.
    Coop.gameActive = false;

    var _Title_commandNewGame = Scene_Title.prototype.commandNewGame;
    Scene_Title.prototype.commandNewGame = function() {
        if (Coop.role === 'guest') {
            Coop.ui.toast('Новую игру начинает хост');
            this._commandWindow.activate();
            return;
        }
        Coop.gameActive = true;
        _Title_commandNewGame.call(this);
    };

    var _Title_start = Scene_Title.prototype.start;
    Scene_Title.prototype.start = function() {
        _Title_start.call(this);
        Coop.gameActive = false;
        Coop.csReset();
        if (Coop.role === 'guest' && Coop.intro) {
            // Died or quit during the prologue: the host sends a fresh newgame.
            Coop.send({ t: 'introAbort' });
            Coop.endIntro();
        }
    };

    var _setupNewGame = DataManager.setupNewGame;
    DataManager.setupNewGame = function() {
        _setupNewGame.call(this);
        if (!Coop.intro) Coop.csReset();
        if (Coop.role === 'host') {
            Coop.host.worldReset = true;
            Coop.owners = Coop.host.data()._coopOwners;
        }
    };

    //=========================================================================
    // Frame hooks
    //=========================================================================

    var _updateScene = SceneManager.updateScene;
    SceneManager.updateScene = function() {
        if (Coop.role) Coop.processInbox();
        _updateScene.call(this);
        if (!Coop.role) return;
        Coop.frame++;
        if (Coop.role === 'host') Coop.host.update();
        else Coop.updateIntro();
        Coop.tryStartPendingBattle();
        if (!Coop.connected() || !$gameParty || !$gameMap) return;
        var state = Coop.sceneState();
        if (state === 'title') return;
        Coop.flushOutgoing();
        Coop.csDirectorTick();
        if (Coop.cs.out.length) {
            Coop.send({ t: 'csb', l: Coop.cs.out });
            Coop.cs.out = [];
        }
        Coop.sendPos();
        if (!Coop.battle) {
            if (Coop.frame % 10 === 0) {
                Coop.pollActors(true);
                Coop.pollParty();
                Coop.pollHostMain();
            }
            if (Coop.frame % 60 === 0) Coop.pollInventory();
        }
    };

    var _Map_update = Game_Map.prototype.update;
    Game_Map.prototype.update = function(sceneActive) {
        _Map_update.call(this, sceneActive);
        if (!Coop.connected()) return;
        Coop.peers.forEach(function(peer) { peer.update(); });
        var directing = Coop.cs.dir && Coop.cs.dir.sent;
        if (!Coop.isMapFollower() && Coop.frame % (directing ? 1 : 6) === 0) Coop.sendEvents();
        Coop.csPump();
        Coop.csSendCamera();
        Coop.updateSpectator();
        Coop.updateFollowerVisibility();
    };

    var _SceneMap_start = Scene_Map.prototype.start;
    Scene_Map.prototype.start = function() {
        _SceneMap_start.call(this);
        if (Coop.parkedMessage) {
            $gameMessage = Coop.parkedMessage;
            Coop.parkedMessage = null;
        }
        if (Coop.cs.follow) Coop.cs.follow.lastRecv = Graphics.frameCount;
        Coop.csLateJoin();
    };

    var _Map_updateScene = Scene_Map.prototype.updateScene;
    Scene_Map.prototype.updateScene = function() {
        _Map_updateScene.call(this);
        if (!SceneManager.isSceneChanging()) this.updateCoopHotkeys();
    };

    Scene_Map.prototype.updateCoopHotkeys = function() {
        var key = Coop.hotkey;
        Coop.hotkey = null;
        if (!key || !Coop.connected() || $gameMap.isEventRunning() || $gameMessage.isBusy()) return;
        if (key === 'party') SceneManager.push(Scene_CoopParty);
        if (key === 'give') SceneManager.push(Scene_CoopGive);
    };

    document.addEventListener('keydown', function(event) {
        if (event.keyCode === 119) {            // F8
            event.preventDefault();
            if (Coop.ui.isOpen()) Coop.ui.close();
            else Coop.ui.open();
        } else if (!Coop.ui.isOpen()) {
            if (event.keyCode === 117) Coop.hotkey = 'party';   // F6
            if (event.keyCode === 118) Coop.hotkey = 'give';    // F7
        }
    }, true);

    var _Input_onKeyDown = Input._onKeyDown;
    Input._onKeyDown = function(event) {
        if (Coop.ui.isOpen()) return;
        _Input_onKeyDown.call(this, event);
    };

    var _Touch_onMouseDown = TouchInput._onMouseDown;
    TouchInput._onMouseDown = function(event) {
        if (Coop.ui.isOpen()) return;
        _Touch_onMouseDown.call(this, event);
    };

    // Title menu entry
    var _TitleCommand_makeCommandList = Window_TitleCommand.prototype.makeCommandList;
    Window_TitleCommand.prototype.makeCommandList = function() {
        _TitleCommand_makeCommandList.call(this);
        this.addCommand('Кооператив', 'coop');
    };

    var _Title_createCommandWindow = Scene_Title.prototype.createCommandWindow;
    Scene_Title.prototype.createCommandWindow = function() {
        _Title_createCommandWindow.call(this);
        this._commandWindow.setHandler('coop', function() {
            Coop.ui.open();
            this._commandWindow.activate();
        }.bind(this));
    };

    //=========================================================================
    // Scene: party control (F6)
    //=========================================================================

    function Window_CoopParty() {
        this.initialize.apply(this, arguments);
    }

    Window_CoopParty.prototype = Object.create(Window_Selectable.prototype);
    Window_CoopParty.prototype.constructor = Window_CoopParty;

    Window_CoopParty.prototype.initialize = function(x, y, width, height) {
        Window_Selectable.prototype.initialize.call(this, x, y, width, height);
        this.refresh();
        this.select(0);
        this.activate();
    };

    Window_CoopParty.prototype.maxItems = function() {
        return $gameParty.members().length;
    };

    Window_CoopParty.prototype.itemHeight = function() {
        return 76;
    };

    Window_CoopParty.prototype.actor = function() {
        return $gameParty.members()[this.index()];
    };

    Window_CoopParty.prototype.drawItem = function(index) {
        var actor = $gameParty.members()[index];
        var rect = this.itemRect(index);
        var bitmap = ImageManager.loadCharacter(actor.characterName());
        if (!bitmap.isReady()) bitmap.addLoadListener(this.refresh.bind(this));
        else this.drawActorCharacter(actor, rect.x + 32, rect.y + 64);
        var x = rect.x + 72;
        this.changeTextColor(this.normalColor());
        this.drawText(actor.name(), x, rect.y + 2, 220);
        if (actor.isDead()) {
            this.changeTextColor(this.deathColor());
            this.drawText('мёртв', x + 220, rect.y + 2, 120);
        }
        this.drawActorHp(actor, x, rect.y + 36, 200);
        this.drawActorMp(actor, x + 216, rect.y + 36, 200);
        var owner = Coop.ownerOf(actor.actorId());
        this.changeTextColor(owner === Coop.myId ? this.textColor(3) : owner === 'host' ? this.textColor(6) : this.textColor(4));
        this.drawText(Coop.playerName(owner), rect.x, rect.y + 2, rect.width - 8, 'right');
        this.resetTextColor();
    };

    function Window_CoopPlayers() {
        this.initialize.apply(this, arguments);
    }

    Window_CoopPlayers.prototype = Object.create(Window_Command.prototype);
    Window_CoopPlayers.prototype.constructor = Window_CoopPlayers;

    Window_CoopPlayers.prototype.initialize = function() {
        this._actor = null;
        Window_Command.prototype.initialize.call(this, 0, 0);
        this.hide();
        this.deactivate();
    };

    Window_CoopPlayers.prototype.windowWidth = function() {
        return 320;
    };

    Window_CoopPlayers.prototype.setup = function(actor, excludeSelf) {
        this._actor = actor;
        this._excludeSelf = excludeSelf;
        this.refresh();
        this.height = this.windowHeight();
        this.x = (Graphics.boxWidth - this.width) / 2;
        this.y = (Graphics.boxHeight - this.height) / 2;
        this.createContents();
        this.refresh();
        this.select(0);
        this.show();
        this.activate();
    };

    Window_CoopPlayers.prototype.makeCommandList = function() {
        var current = this._actor ? Coop.ownerOf(this._actor.actorId()) : null;
        Coop.players.forEach(function(p) {
            if (this._excludeSelf && p.id === Coop.myId) return;
            var label = p.name + (p.id === current ? ' (сейчас)' : '');
            this.addCommand(label, 'player', p.id !== current, p.id);
        }, this);
    };

    function Scene_CoopParty() {
        this.initialize.apply(this, arguments);
    }

    Scene_CoopParty.prototype = Object.create(Scene_MenuBase.prototype);
    Scene_CoopParty.prototype.constructor = Scene_CoopParty;

    Scene_CoopParty.prototype.create = function() {
        Scene_MenuBase.prototype.create.call(this);
        this._helpWindow = new Window_Help(2);
        this._helpWindow.setText('Партия. Enter — передать управление персонажем.\n' +
            'Свои персонажи можно отдать; хост может переназначить любого.');
        this.addWindow(this._helpWindow);
        var y = this._helpWindow.height;
        this._listWindow = new Window_CoopParty(0, y, Graphics.boxWidth, Graphics.boxHeight - y);
        this._listWindow.setHandler('ok', this.onActorOk.bind(this));
        this._listWindow.setHandler('cancel', this.popScene.bind(this));
        this.addWindow(this._listWindow);
        this._playerWindow = new Window_CoopPlayers();
        this._playerWindow.setHandler('player', this.onPlayerOk.bind(this));
        this._playerWindow.setHandler('cancel', this.onPlayerCancel.bind(this));
        this.addWindow(this._playerWindow);
    };

    Scene_CoopParty.prototype.update = function() {
        Scene_MenuBase.prototype.update.call(this);
        if (Coop.frame % 30 === 0 && this._listWindow.active) this._listWindow.refresh();
        if (!Coop.connected() && !SceneManager.isSceneChanging()) this.popScene();
    };

    Scene_CoopParty.prototype.onActorOk = function() {
        var actor = this._listWindow.actor();
        var owner = actor && Coop.ownerOf(actor.actorId());
        if (!actor || (Coop.myId !== 'host' && owner !== Coop.myId)) {
            SoundManager.playBuzzer();
            Coop.ui.toast('Передать можно только своего персонажа');
            return this._listWindow.activate();
        }
        this._playerWindow.setup(actor, false);
    };

    Scene_CoopParty.prototype.onPlayerOk = function() {
        var actor = this._listWindow.actor();
        var target = this._playerWindow.currentExt();
        if (Coop.role === 'host') Coop.hostSetOwner('host', actor.actorId(), target);
        else Coop.send({ t: 'setOwner', actorId: actor.actorId(), owner: target });
        this.onPlayerCancel();
    };

    Scene_CoopParty.prototype.onPlayerCancel = function() {
        this._playerWindow.hide();
        this._playerWindow.deactivate();
        this._listWindow.refresh();
        this._listWindow.activate();
    };

    //=========================================================================
    // Scene: give items (F7)
    //=========================================================================

    function Window_CoopGiveItems() {
        this.initialize.apply(this, arguments);
    }

    Window_CoopGiveItems.prototype = Object.create(Window_ItemList.prototype);
    Window_CoopGiveItems.prototype.constructor = Window_CoopGiveItems;

    Window_CoopGiveItems.prototype.includes = function(item) {
        return !!item;
    };

    Window_CoopGiveItems.prototype.isEnabled = function(item) {
        return !!item;
    };

    function Window_CoopNumber() {
        this.initialize.apply(this, arguments);
    }

    Window_CoopNumber.prototype = Object.create(Window_Base.prototype);
    Window_CoopNumber.prototype.constructor = Window_CoopNumber;

    Window_CoopNumber.prototype.initialize = function() {
        var width = 420, height = this.fittingHeight(2);
        Window_Base.prototype.initialize.call(this, (Graphics.boxWidth - width) / 2,
            (Graphics.boxHeight - height) / 2, width, height);
        this._item = null;
        this._number = 1;
        this._max = 1;
        this._handlers = {};
        this.hide();
        this.deactivate();
    };

    Window_CoopNumber.prototype.setHandler = function(symbol, method) {
        this._handlers[symbol] = method;
    };

    Window_CoopNumber.prototype.setup = function(item, max) {
        this._item = item;
        this._max = max;
        this._number = 1;
        this.refresh();
        this.show();
        this.activate();
    };

    Window_CoopNumber.prototype.number = function() {
        return this._number;
    };

    Window_CoopNumber.prototype.refresh = function() {
        this.contents.clear();
        this.drawItemName(this._item, 0, 0, this.contentsWidth());
        this.drawText('◄ ' + this._number + ' / ' + this._max + ' ►   (▲▼ ±10)', 0,
            this.lineHeight(), this.contentsWidth(), 'center');
    };

    Window_CoopNumber.prototype.update = function() {
        Window_Base.prototype.update.call(this);
        if (!this.active) return;
        var n = this._number;
        if (Input.isRepeated('right')) n++;
        if (Input.isRepeated('left')) n--;
        if (Input.isRepeated('up')) n += 10;
        if (Input.isRepeated('down')) n -= 10;
        n = n.clamp(1, this._max);
        if (n !== this._number) {
            this._number = n;
            SoundManager.playCursor();
            this.refresh();
        }
        if (Input.isTriggered('ok')) {
            SoundManager.playOk();
            this._handlers.ok();
        } else if (Input.isTriggered('cancel')) {
            SoundManager.playCancel();
            this._handlers.cancel();
        }
    };

    function Scene_CoopGive() {
        this.initialize.apply(this, arguments);
    }

    Scene_CoopGive.prototype = Object.create(Scene_MenuBase.prototype);
    Scene_CoopGive.prototype.constructor = Scene_CoopGive;

    Scene_CoopGive.prototype.create = function() {
        Scene_MenuBase.prototype.create.call(this);
        this._target = null;
        this._helpWindow = new Window_Help(2);
        this.addWindow(this._helpWindow);
        var y = this._helpWindow.height;
        this._itemWindow = new Window_CoopGiveItems(0, y, Graphics.boxWidth, Graphics.boxHeight - y);
        this._itemWindow.setHelpWindow(this._helpWindow);
        this._itemWindow.setHandler('ok', this.onItemOk.bind(this));
        this._itemWindow.setHandler('cancel', this.onItemCancel.bind(this));
        this.addWindow(this._itemWindow);
        this._numberWindow = new Window_CoopNumber();
        this._numberWindow.setHandler('ok', this.onNumberOk.bind(this));
        this._numberWindow.setHandler('cancel', this.onNumberCancel.bind(this));
        this.addWindow(this._numberWindow);
        this._playerWindow = new Window_CoopPlayers();
        this._playerWindow.setHandler('player', this.onPlayerOk.bind(this));
        this._playerWindow.setHandler('cancel', this.popScene.bind(this));
        this.addWindow(this._playerWindow);
    };

    Scene_CoopGive.prototype.start = function() {
        Scene_MenuBase.prototype.start.call(this);
        var others = Coop.players.filter(function(p) { return p.id !== Coop.myId; });
        if (!others.length) {
            Coop.ui.toast('Некому передавать');
            return this.popScene();
        }
        if (others.length === 1) {
            this._target = others[0].id;
            this.openItems();
        } else {
            this._playerWindow.setup(null, true);
        }
    };

    Scene_CoopGive.prototype.onPlayerOk = function() {
        this._target = this._playerWindow.currentExt();
        this._playerWindow.hide();
        this._playerWindow.deactivate();
        this.openItems();
    };

    Scene_CoopGive.prototype.openItems = function() {
        this._itemWindow.setCategory('all');
        this._itemWindow.refresh();
        this._itemWindow.select(0);
        this._itemWindow.activate();
        this._helpWindow.setText('Передать предмет: ' + Coop.playerName(this._target));
    };

    Scene_CoopGive.prototype.onItemOk = function() {
        var item = this._itemWindow.item();
        this._numberWindow.setup(item, $gameParty.numItems(item));
    };

    Scene_CoopGive.prototype.onItemCancel = function() {
        this.popScene();
    };

    Scene_CoopGive.prototype.onNumberOk = function() {
        Coop.giveItem(this._target, this._itemWindow.item(), this._numberWindow.number());
        this.onNumberCancel();
    };

    Scene_CoopGive.prototype.onNumberCancel = function() {
        this._numberWindow.hide();
        this._numberWindow.deactivate();
        this._itemWindow.refresh();
        this._itemWindow.activate();
    };

    window.Scene_CoopParty = Scene_CoopParty;
    window.Scene_CoopGive = Scene_CoopGive;

    //=========================================================================
    // DOM overlay: connect / host / status, toasts
    //=========================================================================

    Coop.ui = {
        root: null,
        toasts: null,

        settings: function() {
            try {
                return JSON.parse(localStorage.getItem('coopSettings')) || {};
            } catch (e) {
                return {};
            }
        },

        saveSettings: function(s) {
            try {
                localStorage.setItem('coopSettings', JSON.stringify(s));
            } catch (e) {}
        },

        ensure: function() {
            if (this.root) return;
            var style = document.createElement('style');
            style.textContent = [
                '#coop-ui,#coop-ui *{cursor:default!important}',
                '#coop-ui{position:fixed;top:0;left:0;right:0;bottom:0;z-index:1000;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.6);font-family:sans-serif}',
                '#coop-ui .panel{background:#16110f;color:#e8dccb;border:2px solid #6b4b3a;padding:20px 24px;width:360px;max-width:92vw;box-shadow:0 0 30px #000}',
                '#coop-ui h2{margin:0 0 12px;font-size:20px;color:#d9a46a}',
                '#coop-ui label{display:block;font-size:13px;margin:8px 0 3px;color:#b8a48c}',
                '#coop-ui input{width:100%;box-sizing:border-box;padding:6px 8px;background:#0c0908;color:#e8dccb;border:1px solid #6b4b3a;font-size:15px}',
                '#coop-ui button{margin:10px 6px 0 0;padding:7px 12px;background:#3a2419;color:#f0e2cf;border:1px solid #8a5d43;cursor:pointer;font-size:14px}',
                '#coop-ui button:hover{background:#563424}',
                '#coop-ui .status{margin-top:12px;min-height:18px;font-size:13px;color:#e0b070;white-space:pre-line}',
                '#coop-ui .row{display:flex;gap:8px}#coop-ui .row>div{flex:1}',
                '#coop-ui .players{font-size:14px;line-height:1.6}',
                '#coop-toasts{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:1001;pointer-events:none;font-family:sans-serif}',
                '#coop-toasts div{background:rgba(20,12,10,.88);color:#f0e2cf;border:1px solid #8a5d43;padding:6px 14px;margin-bottom:6px;font-size:14px;text-align:center;transition:opacity .5s}'
            ].join('\n');
            document.head.appendChild(style);
            this.root = document.createElement('div');
            this.root.id = 'coop-ui';
            document.body.appendChild(this.root);
            this.toasts = document.createElement('div');
            this.toasts.id = 'coop-toasts';
            document.body.appendChild(this.toasts);
            this.root.addEventListener('keydown', function(e) { e.stopPropagation(); });
        },

        isOpen: function() {
            return !!this.root && this.root.style.display === 'flex';
        },

        open: function() {
            this.ensure();
            this.root.style.display = 'flex';
            if (Coop.role) this.renderStatus();
            else this.renderMenu();
        },

        close: function() {
            if (this.root) this.root.style.display = 'none';
        },

        status: function(text) {
            var el = this.root && this.root.querySelector('.status');
            if (el) el.textContent = text;
        },

        esc: function(s) {
            return String(s).replace(/[&<>"]/g, function(c) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
            });
        },

        renderMenu: function() {
            var s = this.settings();
            this.root.innerHTML =
                '<div class="panel"><h2>Кооператив</h2>' +
                '<label>Ваше имя</label><input id="coop-name" maxlength="16" value="' + this.esc(s.name || '') + '">' +
                '<div class="row"><div><label>IP хоста</label><input id="coop-ip" value="' + this.esc(s.ip || '') + '" placeholder="26.x.x.x"></div>' +
                '<div style="flex:0 0 90px"><label>Порт</label><input id="coop-port" value="' + this.esc(s.port || DEFAULT_PORT) + '"></div></div>' +
                '<button id="coop-host">Создать сервер</button><button id="coop-join">Подключиться</button><button id="coop-close">Закрыть</button>' +
                '<div class="status"></div></div>';
            var self = this;
            var read = function() {
                var cfg = {
                    name: self.root.querySelector('#coop-name').value.trim() || 'Игрок',
                    ip: self.root.querySelector('#coop-ip').value.trim(),
                    port: Number(self.root.querySelector('#coop-port').value) || DEFAULT_PORT
                };
                self.saveSettings(cfg);
                return cfg;
            };
            this.root.querySelector('#coop-close').onclick = function() { self.close(); };
            this.root.querySelector('#coop-host').onclick = function() {
                var cfg = read();
                self.status('Запуск сервера...');
                Coop.host.start(cfg.port, cfg.name, function(err) {
                    if (err) return self.status('Ошибка: ' + err);
                    self.renderStatus();
                });
            };
            this.root.querySelector('#coop-join').onclick = function() {
                var cfg = read();
                if (!cfg.ip) return self.status('Введите IP хоста');
                if (!(SceneManager._scene instanceof Scene_Title)) {
                    return self.status('Подключаться нужно из главного меню');
                }
                self.status('Подключение к ' + cfg.ip + ':' + cfg.port + '...');
                Coop.guest.connect(cfg.ip, cfg.port, cfg.name, function(err) {
                    if (err) return self.status('Ошибка: ' + err);
                    self.status('Подключено. Ждём ответа хоста...');
                });
            };
        },

        localIps: function() {
            var out = [];
            var ifaces = os.networkInterfaces();
            Object.keys(ifaces).forEach(function(name) {
                ifaces[name].forEach(function(a) {
                    if (a.family === 'IPv4' && !a.internal) out.push(a.address + '  (' + name + ')');
                });
            });
            return out;
        },

        renderStatus: function() {
            var lines = Coop.players.map(function(p) {
                var actor = p.id === 'host' ? null : p.actorId && $gameActors && $gameActors.actor(p.actorId);
                return '• ' + this.esc(p.name) + (p.id === 'host' ? ' (хост)' : '') +
                    (actor ? ' — ' + this.esc(actor.name()) : '');
            }, this).join('<br>');
            var info = Coop.role === 'host'
                ? 'Сервер запущен. Друг подключается к одному из адресов:<br>' +
                  this.localIps().map(this.esc).join('<br>') + '<br>Порт: ' + Coop.host.server.address().port
                : (Coop.ready ? 'Подключено к хосту.' : 'Ожидание хоста...');
            this.root.innerHTML =
                '<div class="panel"><h2>Кооператив</h2>' +
                '<div class="players">' + info + '<br><br>Игроки:<br>' + (lines || '—') + '</div>' +
                '<div style="font-size:12px;color:#9a8670;margin-top:10px">F6 — партия, F7 — передать предмет, F8 — это окно</div>' +
                '<button id="coop-stop">' + (Coop.role === 'host' ? 'Остановить сервер' : 'Отключиться') + '</button>' +
                '<button id="coop-close">Закрыть</button><div class="status"></div></div>';
            var self = this;
            this.root.querySelector('#coop-close').onclick = function() { self.close(); };
            this.root.querySelector('#coop-stop').onclick = function() {
                if (Coop.role === 'host') Coop.host.stop();
                else Coop.guest.disconnect();
                self.renderMenu();
            };
        },

        showPick: function(actors, error, canCreate) {
            this.ensure();
            this.root.style.display = 'flex';
            var buttons = actors.map(function(a) {
                return '<button data-id="' + a.id + '">' + this.esc(a.name) + '</button>';
            }, this).join('');
            this.root.innerHTML =
                '<div class="panel"><h2>Выберите персонажа</h2>' +
                (actors.length ? buttons : '<div>Свободных персонажей нет.</div>') +
                (canCreate ? '<br><button id="coop-create">Создать персонажа (своя предыстория)</button>' : '') +
                '<br><button data-id="0">Только наблюдать</button>' +
                '<div class="status">' + this.esc(error || '') + '</div></div>';
            var self = this;
            var create = this.root.querySelector('#coop-create');
            if (create) {
                create.onclick = function() {
                    Coop.send({ t: 'wantIntro' });
                    self.status('Запуск создания персонажа...');
                };
            }
            Array.prototype.forEach.call(this.root.querySelectorAll('button[data-id]'), function(btn) {
                btn.onclick = function() {
                    var id = Number(btn.getAttribute('data-id'));
                    Coop.send(id ? { t: 'pick', actorId: id } : { t: 'spectate' });
                    self.status('Загрузка мира...');
                };
            });
        },

        toast: function(text) {
            this.ensure();
            var el = document.createElement('div');
            el.textContent = text;
            this.toasts.appendChild(el);
            setTimeout(function() { el.style.opacity = '0'; }, 3500);
            setTimeout(function() { el.remove(); }, 4100);
        }
    };

    // Keep networking alive and the host's world running while unfocused.
    window.addEventListener('beforeunload', function() {
        if (Coop.role === 'host') Coop.host.stop();
        else if (Coop.role === 'guest') Coop.guest.disconnect();
    });

    Coop.log('CoopMod v' + VERSION + ' loaded (protocol ' + PROTOCOL + ')');
})();
