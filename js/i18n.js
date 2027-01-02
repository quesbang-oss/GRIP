(() => {
  'use strict';
  const JA = /[\u3040-\u30ff\u4e00-\u9fff\uff01-\uff5e\u3000-\u303f]/;
  const norm = s => s.replace(/[ \t\r\n]+/g, ' ').trim();

  const EN_LINES = `
双連タックル|Twin Tackle
連鎖震撃|Chain Quake
蜘蛛の巣結界|Web Barrier
三連の渦|Triple Vortex
三重咆哮|Triple Roar
千手|Thousand Hands
追尾乱射|Homing Barrage
爆裂トラップ|Blast Traps
業火ドライブ|Inferno Drive
地殻崩壊|Crust Collapse
爆煙|Smoke Bomb
絶叫衝撃波|Shriek Shockwave
産卵ラッシュ|Egg Rush
発狂モード！ 鬼が凶暴化し、足場が崩れ始めた|FRENZY! The hunter goes berserk and platforms start to crumble
発狂!!|FRENZY!!
見渡す|Look around
体力が減っている。鬼から離れると回復する|Low health. Get away from the hunter to recover
吹き飛び中に壁をつかむと立て直せる|Grab a wall while flying to recover
出口が開いた！EXITの扉へ|Exit unlocked! Head to the EXIT door
「つかむ」を長押し → 離すと勢いよく飛ぶ|Hold "Grab", then release to launch
左クリック長押しで壁をつかむ → 引いて離すと飛ぶ|Hold left click to grab a wall, pull and release to launch
空中で次の壁をつかむとコンボがつながる|Grab the next wall mid-air to keep your combo
👁 を押しながら指を動かすと先を見渡せる|Hold 👁 and drag to look ahead
V を押しながらマウスで先を見渡せる|Hold V and move the mouse to look ahead
⤴ 跳び越えるか上へ逃げる|⤴ Jump over it or go up
↔ 円の外へ。地割れはジャンプ|↔ Leave the circle. Jump the ground waves
↕ 線から外れる・壁の裏へ|↕ Get off the line or behind a wall
↔ 出現先の円から離れる|↔ Move away from the arrival circle
▮ 壁の裏か、輪の外へ|▮ Hide behind a wall or get out of range
↔ 足元の印から離れる|↔ Move away from the mark under you
↕ 矢の線の間をすり抜ける|↕ Slip between the arrow lines
⤴ 罠は跳び越える|⤴ Jump over the traps
⤴ 通り抜ける瞬間にジャンプ|⤴ Jump as it passes you
↔ 着地予告の円から出る|↔ Get out of the landing circle
空振り！体勢を崩した|Missed! It's off balance
拳が抜けない！|Its fists are stuck!
糸を巻き直している|Rewinding its web
目を回している|It's dizzy
息が切れた|Out of breath
影を引き戻している|Pulling its shadows back
匂いを見失った|It lost your scent
罠を仕込み直している|Reloading traps
大きく息切れ！|Completely winded!
岩にめり込んだ！|Stuck in the rubble!
ギリギリ回避！|Close dodge!
ギリギリで振り切った！|Narrow escape!
逃げ切った！|You got away!
ラウンド時間|Round time
攻撃を当てた回数|Hits landed
固有技の使用回数|Skills used
逃走成功|ESCAPED
逃走失敗|CAUGHT
クリアタイム|Clear time
プレイ時間|Play time
逃走コンボ最高|Best escape combo
コンボスコア|Combo score
ギリギリ回避|Close dodges
間一髪の振り切り|Narrow escapes
被弾回数|Times hit
チェックポイント復帰|Checkpoint respawns
最高速度|Top speed
評価ポイント|Rating points
自己ベスト（このステージ・難易度）|Personal best (this stage and difficulty)
移動する|Move
A / D キーで右の目印まで歩こう|Walk right to the marker with A / D
画面左側を触ってスティックを右へ倒し、目印まで歩こう|Touch the left side, push the stick right and walk to the marker
先を見渡す|Look ahead
V キーを押しながらマウスを動かして、先の様子を見よう（視点は普段は自動で追います）|Hold V and move the mouse to look ahead (the camera normally follows you)
👁 を押しながら指を動かして、先の様子を見よう（視点は普段は自動で追います）|Hold 👁 and drag to look ahead (the camera normally follows you)
腕を伸ばしてつかむ|Reach and grab
目印の板にマウスを合わせ、左クリック（または右クリック）を長押し|Point at the marked plank and hold left (or right) click
目印の板の近くで「つかむ」を長押し|Near the marked plank, hold "Grab"
腕で体を引き上げる|Pull yourself up
箱のふちをつかんだままマウスを下へ引く（Space ジャンプも併用）。箱の上に乗ろう|Hold the edge of the block and drag the mouse down (Space helps). Get on top
箱の近くで「つかむ」長押し＋スティックを上へ。JUMP も使って箱の上に乗ろう|By the block, hold "Grab" and push the stick up. Use JUMP too and get on top
壁から壁へ振り子移動|Swing from hold to hold
空中で次の棒をつかむ → 反対の手で次へ。空中で2回つかもう|Grab a bar mid-air, then the next with your other hand. Grab twice in the air
「つかむ」を押したままスティックを右へ。離してまたつかむ。空中で2回つかもう|Hold "Grab" with the stick right, release and grab again. Grab twice in the air
ジャンプと着地|Jump and land
Space でジャンプして、金属の台に着地しよう|Jump with Space and land on the metal platform
JUMP で金属の台に着地しよう|Use JUMP to land on the metal platform
鬼から逃げる|Run from the hunter
鬼が歩いてくる。左の目印まで逃げよう|A hunter is walking over. Flee to the marker on the left
攻撃をかわす|Dodge attacks
足元に円が出たら、光る前に円の外へ。2回かわそう|When a circle appears under you, get out before it bursts. Dodge twice
回避成功！|Dodged!
当たった！もう一度|Hit! Try again
チェックポイント|Checkpoint
緑の目印に触れると記録される。倒されても、ここから再開できる|Touch the marker to save. If you fall, you restart here
脱出と勝利条件（逃走練習）|Escape and win (practice run)
カギを取ると出口が開く。鬼から逃げながら、右奥の扉へ入れば勝ち！|The key opens the exit. Outrun the hunter and enter the door on the far right to win!
つかまった！もう一度|Caught! Try again
位置を戻す|Reset position
チュートリアルをスキップ|Skip tutorial
🔰 チュートリアル|🔰 Tutorial
はじめての方へ|New here?
実際に動かしながら、3〜5分で操作を覚えられます。あとからメニューでいつでも遊べます。|Learn the controls hands-on in 3 to 5 minutes. You can replay it from the menu any time.
🔰 チュートリアルを始める|🔰 Start tutorial
スキップしてメニューへ|Skip to menu
チュートリアル完了！|Tutorial complete!
基本はこれで全部です。最初は難易度 EASY と初心者アシストがおすすめです。|That covers the basics. EASY difficulty with beginner assists is a good start.
アシストONで本編を始める|Play with assists ON
そのまま本編を始める|Play without assists
メニューへ戻る|Back to menu
🔰 チュートリアル（はじめての方はこちら）|🔰 Tutorial (start here)
❓ 操作方法を確認|❓ How to play
🔰 チュートリアルを最初から|🔰 Restart tutorial
初心者向けアシスト|Beginner assists
壁をつかみやすくする|Easier wall grabbing
腕の照準ガイド|Grab aim guide
ジャンプの先行入力（猶予）|Jump buffering (leniency)
プレイ中の操作ガイド|In-game tips
視点・操作・演出|View, controls and effects
視点・照準の感度|Look / aim sensitivity
カメラの距離（左ほど広い）|Camera distance (left = wider)
ボタンの濃さ|Button opacity
演出の強さ|Effect strength
標準|Normal
ひかえめ|Subtle
操作ボタンの割り当てを見る（PC）|Show key bindings (PC)
左腕でつかむ|Grab (left arm)
右腕でつかむ|Grab (right arm)
左クリック / Q / Z|Left click / Q / Z
右クリック / E / X|Right click / E / X
移動・体重移動|Move / lean
W A S D / 矢印|W A S D / Arrows
ジャンプ|Jump
V + マウス|V + mouse
一時停止|Pause
鬼の攻撃|Hunter attack
F / 中クリック|F / middle click
鬼の固有技|Hunter skill
R / 左Shift|R / Left Shift
2P 移動|2P move
矢印|Arrows
2P 攻撃|2P attack
2P 固有技|2P skill
右Shift|Right Shift
＋ マウス — 先を見渡す（視点は普段は自動追従）|+ mouse: look ahead (camera follows automatically)
— 一時停止|: Pause
マウス:|Mouse:
腕を伸ばす向きを決める。|aims your arms.
キーボード:|Keyboard:
体重移動とジャンプ。|shifts your weight and jumps.
押しながら指を動かすと先を見渡せる。|Hold and drag to look ahead.
逃走コンボと駆け引き|Escape combo and mind games
つかむ・飛ぶ・空中でつかむ・回避を、移動しながらつなぐと増える。被弾や立ち止まりで切れる。|Chain grabs, launches, air grabs and dodges while moving. Getting hit or standing still ends it.
鬼の固有技をかわし切ると、鬼に隙ができる。|Fully dodge a hunter's skill and it leaves an opening.
↻ 横向きにすると遊びやすい|↻ Rotate to landscape for the best experience
全画面で遊ぶ方法|How to play fullscreen
● オンライン 確認中…|● Online: checking…
○ オンライン数を取得できません|○ Online count unavailable
開発中テスト版：通信環境や端末により不具合が発生する場合があります|Test build in development: problems may occur depending on your connection or device
RUNNER (逃げる役)|RUNNER
HUNTER (鬼役)|HUNTER
👹 鬼キャラクター選択：おまかせ（ステージ標準）|👹 Hunter: Auto (stage default)
AI DIFFICULTY (敵AIの強さ)|AI DIFFICULTY
📱 全画面で遊ぶ方法|📱 How to play fullscreen
ONLINE MATCH (簡単マッチ)|ONLINE MATCH
操作説明|HOW TO PLAY
👥 FRIENDS (フレンド)|👥 FRIENDS
🎨 CUSTOMIZE (見た目)|🎨 CUSTOMIZE
⚠ 利用上の注意・オンライン通信について|⚠ Notices & online connection
鬼キャラクター選択|CHOOSE A HUNTER
この鬼に決定 (OK)|SELECT (OK)
オンラインプレイ・利用上の注意事項|Online Play & Usage Notices
【オンライン対戦について】|[Online play]
オンライン対戦にはインターネット接続が必要です。|Online play requires an internet connection.
注意事項をもう一度見る|Read again
確認してゲームを開始|Agree and start
SUPPLY SHOP & LOADOUT (ショップ・装備)|SUPPLY SHOP & LOADOUT
🪙 ショップ・装備|🪙 Shop & Equip
🎖 メダルショップ (5)|🎖 Medals (5)
🎭 アクセサリー (3)|🎭 Accessories (3)
🎒 所持品・装備|🎒 Inventory & Equip
🧾 購入履歴|🧾 History
↻ データ再読込|↻ Reload data
購入確認|Confirm Purchase
キャンセル|Cancel
購入する|Buy
購入|Buy
装備する|Equip
装備解除|Unequip
外す|Remove
所持済み|OWNED
装備中|EQUIPPED
装着中|WEARING
装着する|Wear
装着解除する|Take off
🎲 ランダム|🎲 Random
初期に戻す|Reset
🎨 色|🎨 Colors
👄 顔と体|👄 Face & body
✨ 飾り|✨ Extras
🎖 メダル|🎖 Medals
空き枠|Empty
合計ボーナス|Total bonus
メダルを装備すると効果が出ます|Equip medals to get bonuses
逃げる役・鬼役の両方に効きます。タップで装備／解除（最大3個）。|Applies to both runner and hunter. Tap to equip or remove (max 3).
メダル枠（空き）|Empty medal slot
メダルのデータを読み込み中です。|Loading medal data.
メダルのデータを読み込めませんでした。ショップの「データ再読込」を押してください。|Could not load medal data. Press "Reload data" in the shop.
戻る|BACK`;

  const dict = new Map();
  for (const line of EN_LINES.split('\n')) {
    const i = line.indexOf('|'); if (i < 0) continue;
    dict.set(norm(line.slice(0, i)), line.slice(i + 1).replace(/\\n/g, '\n'));
  }

  // v2.2: ステージ選択・新要素。敵は data/enemies.json の "en" から取り込む
  const EN_V22 = `
ステージを選ぶ（ソロ / 2P）|Choose a stage (Solo / 2P)
← タイトルへ|← Title
初心者向け|Beginner
鍵1本|1 key
鍵2本|2 keys
鍵3本|3 keys
高低差|Vertical
配管|Pipes
地下|Underground
区画|Rooms
追跡戦|Chase
高難度|Hard
広い|Wide
和風|Japanese
高所|Heights
森|Forest
待ち伏せ|Ambush
工場|Factory
段差|Ledges
高速|Fast
横長|Long
最終関門|Final
霧|Fog
上下2ルート|Two routes
屋根渡り|Rooftops
曲がり道|Winding
廃遊園地|Abandoned Playground
研究施設|Research Lab
浸水下水道|Flooded Sewer
隔離実験棟|Quarantine Ward
狩り場|Hunting Ground
呪われた社|Cursed Shrine
霧の森|Misty Forest
廃鋳造所|Old Foundry
高速坑道|Speed Tunnel
巨神城塞|Titan Citadel
煙の坑道|Smoke Mine
百鬼の長屋|Yokai Rowhouses
腐った養鶏場|Rotten Coop
落城の道場|Fallen Dojo
糸操りの劇場|Puppet Theater
閉館した人形劇場。中央の舞台の上に出口がある。左右の鍵を集めると2体が合体し、出口がしばらく糸で封鎖される。桟敷席を渡って時間を稼げ。|A shuttered puppet theater. The exit sits above the center stage. Take both keys and the twins fuse, sealing it with thread for a while. Cross the balconies and buy time.
2体の連携|Tag-team hunter
出口封鎖|Exit seal
断ち糸の勲章|Severed Thread Order
糸操りの劇場を生き延びた証。拘束から早く抜け出せる。|Proof you survived the puppet theater. Break free from binds faster.
糸裂き|Thread Rend
三連フック|Triple Hook
🐸 種類|🐸 Type
アーム族|Arm Tribe
フログ族|Frog Tribe
長い腕で壁や足場をつかみ、振り子の勢いで飛び回る逃げ役。|A runner who grabs walls and ledges with long arms and swings around.
腕のリーチが長い|Long arm reach
ジャンプは普通|Ordinary jump
◎ 腕のリーチが長い|◎ Long arm reach
△ ジャンプは普通|△ Ordinary jump
強靭な脚力と驚異的な跳躍力を持つ逃げ役。チャージジャンプで鬼の追跡を振り切れ。ただし、腕のリーチは短い。|A runner with powerful legs and amazing jumps. Shake off the hunter with a charge jump. But the arms are short.
◎ 走りが速い・大ジャンプ・高所の着地に強い|◎ Fast runner, huge jumps, safe high landings
△ 腕のリーチが短い|△ Short arm reach
難破船の港|Wreck Harbor
座礁した海賊船が眠る夜の港。積み荷と帆柱の板を盾にして、散弾の射線を切ろう。出口は右端の高台にある。|A night harbor where stranded pirate ships sleep. Use the cargo and mast platforms to break the line of fire. The exit is up on the far right.
難破船の港を生き延びた証。腕がより遠くまで届く。|Proof you survived Wreck Harbor. Your arms reach farther.
STAGE 16 初回クリア報酬|First-clear reward for STAGE 16
遠距離射撃|Ranged shots
引き寄せ|Pull-in
弾を込め直している|Reloading
↔ 距離を取る・壁を盾に|↔ Keep away, use cover
★ 最強|★ APEX
★ 最強の鬼 ★|★ APEX HUNTER ★
！発見|SPOTTED!
…キタ|…here
完全体|FUSED
糸が震えている… 2体が合体する！|The threads tremble… the twins are fusing!
出口が糸で封鎖された！|The exit is sealed with thread!
糸が崩れた！ 出口が開いた|The threads broke! The exit is open
出口は糸で封鎖中！ 逃げて時間を稼げ|Exit sealed! Stay alive until the thread breaks
朽ち果てた山城の道場。姿を消すハンぺの足音を聞き分け、屋根伝いに鍵を集めて左上の門から脱出する。石灯籠の多い地面は足場にも盾にもなる。|A rotting dojo in a fallen mountain castle. Listen for the invisible Hanpe, cross the rooftops for the keys and escape by the upper-left gate. Stone lanterns on the ground give footholds and cover.
足音に注意|Mind the footsteps
屋根の足場|Rooftop footing
落武者の鍔|Fallen Warrior's Guard
落城の道場を生き延びた証。落下や衝撃への耐性が増す。|Proof you survived the fallen dojo. Raises fall and impact resistance.
亡霊の太刀|Phantom Blade
突進よけの柵|Charge-blocking fences
高い足場|High platforms
打ち捨てられた養鶏場。低い柵でトリの突進を止め、足場を跳び渡って鍵を集める。長い地面の直線は突進の餌食。|An abandoned chicken farm. Low fences stop Tori's charge; hop across platforms to collect the keys. Long open ground is its hunting lane.
壁も棒も多い入門ステージ。腕移動の練習に。|A starter stage full of walls and bars. Practice moving with your arms.
縦に広い施設。上の通気ダクトが抜け道。|A tall facility. The upper air ducts are your way out.
配管だらけの地下水路。ぶら下がって渡る。|An underground waterway full of pipes. Swing across.
区画が連なる実験棟。回り込みが鍵。|Connected lab rooms. Circling around is the key.
逃げ道を読み合う本番の狩り場。|The real hunting ground: read each other's routes.
鳥居の並ぶ社。足場を選んで高く逃げる。|A shrine lined with torii. Pick your footing and escape upward.
霧の立ちこめる森。見通しが悪い。|A forest thick with mist. Hard to see far.
鉄と火の廃工場。段差を使って距離を取る。|A ruined works of iron and fire. Use ledges to gain distance.
横に長い坑道。連続スイングで振り切る。|A long tunnel. Chain swings to shake it off.
最も高い城塞。空中にいれば地震を避けられる。|The tallest fortress. Stay airborne to dodge quakes.
煙と霧に沈んだ坑道。下の道は速いが吸引煙の餌食。上の配管と仕切り壁で煙をやり過ごせる。|A mine sunk in smoke. The low road is fast but exposed to Suction Smoke. Ride it out on the upper pipes or behind dividers.
提灯がゆれる怪しい長屋街。屋根から屋根へ高低差を使って逃げる。低い塀の裏は金切り声を防ぐ盾になる。|Eerie rowhouses under swaying lanterns. Flee across the roofs. Low walls shield you from the Shriek.
タックル|Tackle
シュタイン|Stein
スパイデー|Spidey
ポリー|Polly
シャウト|Shout
ブリンク|Blink
トラッカー|Tracker
トラップマスター|Trap Master
スピードデーモン|Speed Demon
タイタン|Titan
シャドウタックル|Shadow Tackle
メガスマッシュ|Mega Smash
スパイダーウェブ|Spider Web
ポルターワープ|Polter Warp
アビスシャウト|Abyss Shout
ブラックアウト|Blackout
ブラッドトレース|Blood Trace
ベアトラップ|Bear Trap
ハイパードライブ|Hyper Drive
タイタンクエイク|Titan Quake
⇄ 操作反転|⇄ CONTROLS REVERSED
🌫 吸引中|🌫 BEING PULLED
壁や棒をつかむと耐えられる|Grip a wall or bar to resist
👁ボタンの大きさ|👁 button size
👁ボタンの位置|👁 button position
位置を調整|Move it
👁をドラッグして置きたい場所へ|Drag 👁 where you want it
自動配置に戻す|Auto position
取り消し|Cancel
完了|Done
押しながら指を動かすと先を見渡せる。大きさと位置はSETTINGSで変えられる。|Hold and drag to look ahead. Change size and position in SETTINGS.`;
  for (const line of EN_V22.split('\n')) {
    const i = line.indexOf('|'); if (i > 0 && !dict.has(norm(line.slice(0, i)))) dict.set(norm(line.slice(0, i)), line.slice(i + 1));
  }
  for (const e of (window.GRIP_DATA && window.GRIP_DATA.enemies) || []) {
    if (!e.en) continue;
    for (const k of Object.keys(e.en)) {
      const ja = e[k] !== undefined ? e[k] : e.whiff && e.whiff[k];
      if (typeof ja === 'string') dict.set(norm(ja), e.en[k]);
    }
  }

  const EN_PATTERNS = [
    [/^(\d+)\. (.+)$/, (m, t) => `${m[1]}. ${t(m[2])}`],
    [/^▶ STAGE (\d+) をプレイ$/, m => `▶ PLAY STAGE ${m[1]}`],
    [/^能力: (.+?) \(CD (.+?)\) \/ 攻撃:(\d+) \/ リーチ:(\d+)$/, (m, t) => `Skill: ${t(m[1])} (CD ${m[2]}) / ATK ${m[3]} / Reach ${m[4]}`],
    [/^能力: (.+?) \[(.+)\]$/, (m, t) => `Skill: ${t(m[1])} [${t(m[2])}]`],
    [/^能力: (.+)$/, (m, t) => `Skill: ${t(m[1])}`],
    [/^回避: (.+)$/, (m, t) => `Counter: ${t(m[1])}`],
    [/^(速度|攻撃|追跡) ([★☆]+)$/, m => `${{ '速度': 'Speed', '攻撃': 'Power', '追跡': 'Chase' }[m[1]]} ${m[2]}`],
    [/^左右が逆！ ([\d.]+)s$/, m => `Left and right are swapped! ${m[1]}s`],
    [/^RUNNER \(逃げる役\)( · .+)$/, m => `RUNNER${m[1]}`],
    [/^● オンライン (\d+)人$/, m => `● ${m[1]} online`],
    [/^🪙 (\d+) コイン$/, m => `🪙 ${m[1]} Coins`],
    [/^🪙 SHOP & EQUIP \((\d+) コイン\)$/, m => `🪙 SHOP & EQUIP (${m[1]} Coins)`],
    [/^🎖 メダル (\d+) \/ (\d+)$/, m => `🎖 Medals ${m[1]} / ${m[2]}`],
    [/^装備中 (\d+) \/ (\d+)$/, m => `Equipped ${m[1]} / ${m[2]}`],
    [/^(.+?)  ／  鬼: (\S+(?: \S+)*?)( \[.+\])?$/, (m, t) => `${m[1]}  /  Hunter: ${t(m[2])}${m[3] || ''}`],
    [/^(.*) DOWN! 近くにいると蘇生できる$/, m => `${m[1]} DOWN! Stay close to revive`],
    [/^(.*) が退出しました$/, m => `${m[1]} left`],
    [/^(.*) が参加しました$/, m => `${m[1]} joined`],
    [/^友達に番号「(\w+)」を伝えてください（最大(\d+)人）$/, m => `Give friends the number "${m[1]}" (max ${m[2]})`],
    [/^番号「(\w+)」。あなたがフレンド登録した人だけ入れます（最大(\d+)人）$/, m => `Number "${m[1]}". Only your friends can join (max ${m[2]})`],
    [/^👹 鬼キャラクター選択：(.+)（(.+)）$/, (m, t) => `👹 Hunter: ${t(m[1])} (${t(m[2])})`],
    [/^(.*)（あなた）( ★)?$/, m => `${m[1]} (you)${m[2] || ''}`],
    [/^鬼: (.+)$/, (m, t) => `Hunter: ${t(m[1])}`],
    [/^START NOW（あと(\d+)秒）$/, m => `START NOW (${m[1]}s)`],
    [/^まもなく開始\.\.\. (\d+)$/, m => `Starting soon... ${m[1]}`],
    [/^(.+) に捕まった$/, (m, t) => `Caught by ${t(m[1])}`],
    [/^(.+) が逃げる役を倒しました！$/, (m, t) => `${t(m[1])} took down the runner!`],
    [/^(.+) の攻撃に倒れた…。$/, (m, t) => `You fell to ${t(m[1])}'s attack…`],
    [/^脱出成功: (.+)$/, m => `Escaped: ${m[1].replace(/、/g, ', ')}`],
    [/^(.+) を生還！（鬼: (.+)）$/, (m, t) => `You survived ${m[1]}! (Hunter: ${t(m[2])})`]
  ];

  const LANGS = { ja: { label: '日本語' }, en: { label: 'English', dict, patterns: EN_PATTERNS } };
  const read = () => { try { return localStorage.getItem('grip_lang'); } catch (_) { return null; } };
  let lang = LANGS[read()] ? read() : (/^ja/i.test(navigator.language || 'ja') ? 'ja' : 'en');

  function tr(s) {
    const L = LANGS[lang];
    if (!L.dict || typeof s !== 'string') return s;
    const m = s.match(/^([ \t\r\n]*)([\s\S]*?)([ \t\r\n]*)$/), core = m[2];
    if (!JA.test(core)) return s;
    const key = norm(core);
    let out = L.dict.get(key);
    if (out === undefined && key.endsWith('!') && L.dict.has(key.slice(0, -1))) out = L.dict.get(key.slice(0, -1)) + '!';
    if (out === undefined) for (const [re, fn] of L.patterns) { const g = core.match(re); if (g) { out = fn(g, tr); break; } }
    return out === undefined ? s : m[1] + out + m[3];
  }
  window.gripTr = tr;

  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const texts = new WeakMap(), attrs = new WeakMap();
  const skipped = el => !el || el.closest('script,style,textarea,[data-noi18n]');
  function swap(rec, current, write) {
    const ja = rec && current === rec.out ? rec.ja : current;
    if (!rec && !JA.test(ja)) return null;
    const out = tr(ja);
    if (out !== current) write(out);
    return { ja, out };
  }
  function doText(n) {
    if (skipped(n.parentElement)) return;
    const r = swap(texts.get(n), n.nodeValue, v => { n.nodeValue = v; });
    if (r) texts.set(n, r);
  }
  function doAttr(el, name) {
    if (!el.hasAttribute(name) || el.closest('[data-noi18n]')) return;
    let map = attrs.get(el); if (!map) attrs.set(el, map = {});
    const r = swap(map[name], el.getAttribute(name), v => el.setAttribute(name, v));
    if (r) map[name] = r;
  }
  function walk(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    for (const a of ATTRS) doAttr(node, a);
    for (const c of node.childNodes) walk(c);
  }
  function apply() {
    document.documentElement.lang = lang;
    walk(document.body);
    for (const b of document.querySelectorAll('.lang-toggle')) b.textContent = lang === 'ja' ? '🌐 English' : '🌐 日本語';
  }
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  for (const b of document.querySelectorAll('.lang-toggle')) b.addEventListener('click', () => {
    lang = lang === 'ja' ? 'en' : 'ja';
    try { localStorage.setItem('grip_lang', lang); } catch (_) {}
    apply();
  });
  apply();
})();
