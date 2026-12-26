// SPDX-License-Identifier: MIT
// Exercise real keyboard and handset controls on a running --rides site.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.WUSHAN_PLAYWRIGHT_CORE ? 'playwright-core' : 'playwright')
const { vehicles } = require('../../game/rides/vehicles.json')

async function run() {
  const browser = await chromium.launch({
    channel: process.env.WUSHAN_BROWSER || undefined,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    // Exercise the windowed controls without capturing the desktop cursor.
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', {
      value: undefined, configurable: true
    }))
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
    // Sample the final transforms just before drawing. The ride extension
    // restores the walking skeleton immediately after each render.
    await page.addInitScript(() => {
      const bus = window.__THREE_DEVTOOLS__ ??= new EventTarget()
      bus.addEventListener('observe', ({detail}) => {
        if (detail.isScene) (window.rideScenes ??= []).push(detail)
      })
    })
    const port = Number(process.argv[2] || 4187)
    await page.goto(`http://127.0.0.1:${port}/play.html?capture`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 90000 })
    const tick = n => page.evaluate(n => { window.wushan.renderSteps(n) }, n)
    const read = (id, n) => page.evaluate(([id, n]) => {
      const g = window.wushan
      g.renderSteps(n)
      const { actor, vehicles } = g.data().state
      const { yaw, speed, odometer, steer, lastUsed } = vehicles[id]
      return { riding: actor.riding, action: actor.transition?.kind, target: actor.transition?.id,
        position: actor.p, yaw, speed, odometer, steer, lastUsed }
    }, [id, n])
    await tick(6)
    await page.evaluate(async () => { await window.wushan.warm() })
    const rig = (spec, reset = false) => page.evaluate(([key, reset]) => {
      const scene = window.rideScenes.find(s => s.getObjectByName('player-skin'))
      if (reset) {
        const skin = scene.getObjectByName('player-skin')
        let wheel
        scene.traverse(o => {
          if (o.material?.name?.toLowerCase() === key + '-steering') wheel = o
        })
        const render = scene.onBeforeRender
        const ref = [], wrists = []
        window.finishCheck = () => { scene.onBeforeRender = render }
        scene.onBeforeRender = function (...args) {
          render.apply(this, args)
          const inverse = wheel.matrixWorld.clone().invert()
          const local = o => o.position.clone().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inverse)
          const offset = name => local(skin.skeleton.getBoneByName(name))
          const hands = ['handL', 'handR', 'fingersL', 'fingersR', 'wristL', 'wristR'].map(offset)
          const forearm = ['L', 'R'].map(end => {
            const wrist = skin.skeleton.getBoneByName('wrist' + end)
            const axis = wrist.position.clone().set(0, -1, 0).transformDirection(wrist.matrixWorld)
              .transformDirection(inverse)
            return axis.dot(offset('wrist' + end).sub(offset('elbow' + end)).normalize())
          })
          const flexion = ['L', 'R'].map(end => {
            const wrist = offset('hand' + end)
            return wrist.clone().sub(offset('elbow' + end)).angleTo(offset('fingers' + end).sub(wrist))
          })
          // The F1 driver rolls the palm about the grip. Check the contact
          // points on both sides of each grip, independently of wrist travel.
          const contact = key === 'formula' ? ['L', 'R'].flatMap(side =>
            ['fingers', 'tips', 'indexPad', 'middleTip', 'thumbPad'].map(part => offset(part + side))
          ) : hands
          if (!ref.length) {
            ref.push(...contact)
            wrists.push(hands[4], hands[5])
          }
          const head = skin.skeleton.getBoneByName('head')
          const shell = skin.skeleton.getBoneByName('helmet')
          const forward = node => node.position.clone().set(0, 0, -1).transformDirection(node.matrixWorld)
          window.check = {
            separation: offset('helmet').distanceTo(offset('head')),
            helmetYaw: forward(head).angleTo(forward(shell)),
            wristTravel: Math.max(...wrists.map((p, i) => p.distanceTo(hands[i + 4]))),
            error: Math.max(...contact.map((p, i) => p.distanceTo(ref[i]))),
            alignment: Math.min(...forearm),
            flexion: Math.max(...flexion),
            shell: hands.slice(0, 2).map(p => p.distanceTo(offset('helmet'))),
            angle: 2 * Math.acos(Math.min(1, Math.abs(wheel.quaternion.w))),
            helmet: skin.skeleton.getBoneByName('helmet').visible
          }
        }
      }
      window.wushan.renderSteps(1)
      return window.check
    }, [spec.id, reset])
    // A correct grip at rest can hide a collapsed torso or crossed legs
    // mid-turn. Inspect the actual matrices on the way in AND on the way out.
    const transfer = (spec, ticks, stopped = false) => page.evaluate(([spec, ticks, stopped]) => {
      const scene = window.rideScenes.find(s => s.getObjectByName('player-skin'))
      const skeleton = scene.getObjectByName('player-skin').skeleton
      const formula = spec.id === 'formula'
      const tractor = spec.id === 'tractor'
      const trike = spec.id === 'courier' || spec.id === 'tricycle'
      const lastTurn = new Map()
      let chassis, rim, previousAxis, exitSide
      if (formula || tractor || trike) {
        scene.traverse(o => {
          if (o.material?.name?.toLowerCase() === spec.id + '-steering') {
            rim = o
            chassis = o.parent
          }
        })
      }
      const bone = name => skeleton.getBoneByName(name)
      const point = name => bone(name).position.clone().setFromMatrixPosition(bone(name).matrixWorld)
      const distance = (a, b) => point(a).distanceTo(point(b))
      const preparing = formula && window.wushan.actor().sample.mode === 'ground'
      const start = preparing && window.wushan.author.status().base.tick
      const previous = scene.onBeforeRender
      const bounds = {}
      let frames = 0
      const record = (k, value) => {
        const [min, max] = bounds[k] || [Infinity, -Infinity]
        bounds[k] = [Math.min(min, value), Math.max(max, value)]
      }
      scene.onBeforeRender = function (...args) {
        previous.apply(this, args)
        const {sample, interruption} = window.wushan.actor()
        if (trike && (interruption?.kind === 'dismount' || (exitSide && sample.mode === 'ground'))) {
          if (interruption) exitSide = sample.side
          const progress = interruption?.progress ?? 1
          const frame = chassis.matrixWorld.clone().invert()
          const outward = name => point(name).set(0, 0, -1).transformDirection(bone(name).matrixWorld)
            .transformDirection(frame).x * exitSide
          // Look towards the landing before the first boot reaches it.
          if (progress > .35) record('exitGaze', outward('head'))
          if (progress > .57) record('exitTurn', outward('thorax'))
          if (progress > .82) record('exitHips', outward('hip'))
          if (progress > .89 && interruption) {
            for (const foot of ['footL','footR']) record('exitFeet', outward(foot))
          }
          if (!interruption) record('walkOut', outward('head'))
        }
        if (spec.cabin && (sample.mode === 'transfer' || (preparing && sample.mode === 'ground'))) {
          for (const end of ['L', 'R']) {
            const wrist = point('hand' + end)
            const forearm = wrist.clone().sub(point('elbow' + end))
            record('flexion', point('fingers' + end).sub(wrist).angleTo(forearm))
          }
        }
        if (preparing && sample.mode === 'ground') {
          const elapsed = window.wushan.author.status().base.tick - start
          const local = chassis.matrixWorld.clone().invert()
          const side = Math.sign(point('hip').applyMatrix4(local).x)
          const reach = side < 0 ? 'L' : 'R'
          const hub = rim.position.clone().setFromMatrixPosition(rim.matrixWorld).applyMatrix4(local)
          // Both hands point into the car until the driver actually steps
          // across. Check the palm and fingers in chassis space.
          if (elapsed >= 94 && elapsed <= 128) {
            const end = side < 0 ? 'R' : 'L'
            const hand = point('hand' + end)
            const forward = point('fingers' + end).sub(hand).transformDirection(local)
            const palm = hand.clone().set(side, 0, 0).transformDirection(bone('hand' + end).matrixWorld)
            record('inward', -side * forward.x)
            record('palmDown', -palm.transformDirection(local).y)
          }
          // The wrist follows the moving grip before either foot leaves the ground.
          if (elapsed >= 75 && elapsed <= 148) {
            const wrist = point('hand' + reach)
            // Sample the side window before and after the lift. The wrist
            // travels forward under the rail before clearing its outer edge.
            record('opening', wrist.applyMatrix4(local).y)
            record('digits', point('tips' + reach).applyMatrix4(local).y)
          }
          if (elapsed >= 94 && elapsed <= 128) {
            const wrist = point('hand' + reach).applyMatrix4(rim.matrixWorld.clone().invert())
            record('release', wrist.distanceTo(wrist.clone().set(side * .271, .12, .027)))
            for (const end of ['L', 'R'])
              record('planted', point('foot' + end).applyMatrix4(local).y)
          }
          if (elapsed <= 95) record('lowered', hub.y - rim.position.y)
          if (elapsed >= 128) record('wheelLift', hub.y - rim.position.y)
          if (elapsed > 20 && elapsed < 165) {
            for (const end of ['L', 'R'])
              record('elbows', point('elbow' + end).y - point('head').y)
          }
          previousAxis = point('hip').set(1, 0, 0).transformDirection(bone('hip').matrixWorld)
          return
        }
        if (sample.mode !== 'transfer' || (!spec.cabin && sample.action !== 'ride')) return
        frames++
        if (tractor || trike) {
          // Link lengths alone miss an inverted knee or a rolled wrist.
          // Compare rotations on consecutive physics ticks on both sides.
          const chassisInverse = chassis.matrixWorld.clone().invert()
          const t = interruption.kind === 'mount' ? interruption.progress : 1 - interruption.progress
          const local = name => point(name).applyMatrix4(chassisInverse)
          for (const side of ['L','R']) {
            for (const part of ['thigh','shin','foot','hand','wrist']) {
              const joint = bone(part + side)
              const spin = joint.quaternion.clone().setFromRotationMatrix(joint.matrixWorld).normalize()
              if (lastTurn.has(joint)) record('rotation', spin.angleTo(lastTurn.get(joint)))
              lastTurn.set(joint, spin)
            }
            if (t > .16) {
              const right = name => point('hip').set(1,0,0).transformDirection(bone(name + side).matrixWorld)
              record('ankle', right('foot').angleTo(right('shin')))
              record('hinge', right('thigh').angleTo(right('shin')))
            }
          }
          if (trike && t >= .5) {
            // The inner foot carries the weight while the other crosses
            // the sill. Both soles finish on the ribbed rubber mat.
            const deck = spec.id === 'courier' ? .336 : .263
            const inside = sample.side < 0 ? 'R' : 'L'
            for (const end of ['L','R']) {
              const boot = local('foot' + end)
              if (end === inside) record('supportFoot', boot.y - deck)
              if (t > .94) {
                record('deck', boot.y - deck)
                record('heel', -boot.z)
                const up = boot.clone().set(0,1,0)
                const normal = up.clone().transformDirection(bone('foot' + end).matrixWorld)
                record('sole', normal.transformDirection(chassisInverse).angleTo(up))
              }
            }
          }
          if (tractor && t > .47 && t < .50) {
            const boot = local('foot' + (sample.side < 0 ? 'L' : 'R'))
            record('step', boot.y)
          }
          record('boots', distance('footL','footR'))
          if (tractor) record('kneeRoom', local('knee' + (sample.side < 0 ? 'L' : 'R')).x * sample.side)
        }
        if (stopped && !spec.cabin && sample.stage === 0 && sample.gear < 1) {
          // A kick scooter has no helmet to return. Neither hand may
          // jump back to its handlebar after the rider steps away.
          for (const hand of ['handL', 'handR']) record('restingHand', point(hand).y - point('hip').y)
        }
        record('shoulders', distance('armL', 'armR'))
        record('torso', distance('hip', 'neck'))
        const across = point('hip').set(1, 0, 0).transformDirection(bone('hip').matrixWorld)
        if (formula) {
          // A driver climbing in faces towards the car. On exit they turn
          // towards the landing foot, even with the other side selected.
          const out = interruption.kind === 'dismount'
          const t = out ? interruption.progress : .31 + .69 * interruption.progress
          if (out ? t <= .28 : t >= .78) {
            const local = chassis.matrixWorld.clone().invert()
            record('elbowClearance', -point('elbowL').applyMatrix4(local).x)
            record('elbowClearance', point('elbowR').applyMatrix4(local).x)
          }
          if (out ? t >= .565 && t <= .685 : t >= .31 && t <= .42) {
            const forward = across.clone().set(0, 0, -1).transformDirection(chassis.matrixWorld)
            record('facing', across.dot(forward) * sample.side * (out ? -1 : 1))
          }
          // Measure the rendered hand in the chassis frame. The upper
          // surface of the rail is below the palm, not at the wrist origin.
          if (out ? t >= .407 && t <= .668 : t >= .34 && t <= .68) {
            const local = chassis.matrixWorld.clone().invert()
            const anchor = point('hand' + (sample.side < 0 ? 'L' : 'R')).applyMatrix4(local)
            const target = anchor.clone().set(sample.side * .276, anchor.y, -.392)
            record('brace', anchor.distanceTo(target))
            record('supportHeight', anchor.y)
            const up = across.clone().set(0, 1, 0).transformDirection(chassis.matrixWorld)
            record('bend', point('neck').sub(point('hip')).angleTo(up))
            const hub = rim.position.clone().setFromMatrixPosition(rim.matrixWorld).applyMatrix4(local)
            record('wheelLift', hub.y - rim.position.y)
          }
          if (stopped && previousAxis) record('pivot', previousAxis.angleTo(across))
          previousAxis = across
        }
        record('knees', point('kneeR').sub(point('kneeL')).dot(across))
        // On stairs the feet can be at different heights on the same step.
        if (!spec.cabin || spec.id === 'formula')
          record('feet', point('footR').sub(point('footL')).dot(across))
        for (const side of ['L', 'R']) {
          record('thigh', distance('thigh' + side, 'knee' + side))
          record('shin', distance('knee' + side, 'foot' + side))
          record('upperArm', distance('arm' + side, 'elbow' + side))
          record('forearm', distance('elbow' + side, 'wrist' + side))
        }
      }
      try {
        if (preparing) {
          for (let i = 0; i < 234; i += 3) window.wushan.renderSteps(3)
        }
        while (ticks > 0) {
          const active = window.wushan.actor().sample.mode === 'transfer'
          const step = active || !frames ? Math.min(ticks, tractor || trike || (stopped && formula) ? 1 : 4) : ticks
          window.wushan.renderSteps(step)
          ticks -= step
        }
        return {frames, bounds, formula, tractor, trike, stopped, preparing, exitSide}
      } finally {
        scene.onBeforeRender = previous
      }
    }, [spec, ticks, stopped])
    const checkPose = ({frames, bounds, formula, tractor, trike, stopped, preparing, exitSide}, name) => {
      if (trike) {
        if (exitSide) {
          assert.ok(bounds.exitGaze && bounds.exitTurn && bounds.exitHips && bounds.exitFeet && bounds.walkOut,
            name + ' 未测到转身、落脚或步行衔接')
        }
        assert.ok(bounds.rotation && bounds.supportFoot && bounds.sole && bounds.deck && bounds.hinge && bounds.ankle, name + ' 未测到脚垫或关节')
      }
      if (tractor) {
        assert.ok(bounds.rotation && bounds.step && bounds.hinge && bounds.ankle, name + ' 未测到踏板或关节')
      }
      if (formula) {
        assert.ok(bounds.facing, name + ' 未测到跨步转身')
        assert.ok(bounds.elbowClearance && bounds.brace && bounds.bend && bounds.wheelLift, name + ' 未测到撑杆和方向盘抬起')
        if (preparing) {
          assert.ok(bounds.inward && bounds.palmDown, name + ' 未测到支撑手朝向')
          assert.ok(bounds.opening && bounds.digits && bounds.flexion && bounds.lowered && bounds.release && bounds.planted && bounds.elbows, name + ' 未测到手动抬盘')
        }
        if (stopped) assert.ok(bounds.pivot, name + ' 未测到骨盆旋转')
      }
      assert.ok(frames >= 8, name + ' 上下车采样不足')
      const limits = {shoulders:[.33, .43], torso:[.50, .60], knees:[.04, .7], feet:[.04, .8],
        rotation:[0,.41], hinge:[0,.01], ankle:[0,.61], step:[.357,.427],
        exitGaze:[.80,1.001], exitTurn:[.77,1.001], exitHips:[.84,1.001], exitFeet:[.91,1.001], walkOut:[.85,1.001],
        supportFoot:[.104,.115], deck:[.105,.109], sole:[0,.012], heel:[.56,.61], boots:[.145,.85], kneeRoom:[.07,1.5],
        thigh:[.37, .46], shin:[.35, .44], upperArm:[.24, .33], forearm:[.21, .29], restingHand:[-.1, .1],
        inward:[.55, 1.001], palmDown:[.87, 1.001], elbowClearance:[.17, .235],
        opening:[.69, .845], digits:[.65, .823], flexion:[0, .81], supportHeight:[.92, .946],
        release:[0, .002], planted:[.10, .11], lowered:[-.001, .001], elbows:[-.85, .12],
        facing:[.30, 1.001], pivot:[0, .16], brace:[0, .009], bend:[.755, 1.5], wheelLift:[.12, .16]}
      for (const [part, [min, max]] of Object.entries(bounds)) {
        const [lo, hi] = limits[part]
        assert.ok(min >= lo && max <= hi, name + ' ' + part + ' ' + [min, max].join('..'))
      }
    }
    const nearby = await page.evaluate(() => window.wushan.fleet({ limit: 60 }).items)
    const idOf = spec => {
      const matches = nearby.filter(item => item.name === spec.name)
      assert.equal(matches.length, 1, spec.name)
      return matches[0].id
    }
    for (const spec of vehicles) {
      const id = idOf(spec)
      const [x, y, z] = spec.spot
      const [side, offset] = spec.cabin?.entry || [0.68, 0]
      if (spec.cabin) {
        // Include both free-pose ends of the transfer and check every tick
        // of a complete, stationary entry and exit on the other side.
        await page.evaluate(p => window.wushan.command({ type:'visit', p, yaw:-Math.PI / 2, pitch:-.32 }),
          [x - side, y + .03, z - offset])
        await tick(15)
        await page.keyboard.press('f')
        checkPose(await transfer(spec, 206, true), spec.name + ' 停稳上车')
        await page.keyboard.down('d')
        await page.keyboard.press('f')
        await page.keyboard.up('d')
        checkPose(await transfer(spec, 190, true), spec.name + ' 停稳下车')
        await tick(6)
      }
      if (spec.id === 'scooter') {
        await page.evaluate(p => window.wushan.command({ type:'visit', p, yaw:-Math.PI / 2, pitch:-.32 }),
          [x - side, y + .03, z - offset])
        await tick(15)
        await page.keyboard.press('f')
        await tick(260)
        await page.keyboard.press('f')
        await tick(1)
        const stopped = await transfer(spec, 238, true)
        checkPose(stopped, spec.name + ' 停稳下车')
        assert.ok(stopped.bounds.restingHand, '未测到滑板车下车后的收手动作')
        await tick(6)
      }
      // Teleport the pedestrian only. Use F and the actual driver, including
      // ground contacts, to move the vehicle from its original parking spot.
      await page.evaluate(p => {
        window.wushan.command({ type: 'visit', p, yaw: Math.PI / 2, pitch: -0.32 })
      }, [x + side, y + 0.03, z - offset])
      await tick(15)
      await page.keyboard.press('f')
      if (spec.id !== 'formula') {
        const entering = await read(id, 45)
        assert.equal(entering.target, id, id)
        assert.equal(entering.action, 'mount', id)
      }
      // After the two standing scooters, the first moped must still have
      // its own pickup. Sample halfway through the helmet lift, before entry.
      const pickup = spec.id === 'b110s'
      if (pickup) {
        await tick(38)
        const lift = await rig(spec, true)
        const stage = await page.evaluate(() => window.wushan.actor().sample.stage)
        await page.evaluate(() => window.finishCheck())
        assert.equal(stage, 0, id)
        assert.ok(lift.helmet && lift.shell.every(d => d > .11 && d < .18), id + ' 双手没有托住头盔')
      }
      checkPose(await transfer(spec, pickup ? 155 : 194), spec.name + ' 上车')
      const start = await read(id, 1)
      assert.equal(start.riding, id, id)
      const straight = await rig(spec, true)
      if (!spec.cabin) {
        assert.equal(straight.helmet, !['scooter', 'e2-plus'].includes(spec.id), id)
      }
      if (spec.id === 'delivery') {
        for (const delta of [-2.1, 1.7, 3.05]) {
          await page.evaluate(yaw => window.wushan.command({type:'look', yaw, pitch:-.24}), start.yaw + delta)
          await tick(5)
          const view = await rig(spec)
          assert.ok(view.helmet && view.separation < .015 && view.helmetYaw < .01, '转头时头盔错位')
        }
        await page.keyboard.press('Home')
        await tick(5)
        assert.ok(Math.abs(await page.evaluate(() => window.wushan.actor().sample.looking)) < .01, '视角未回正')
      }
      await page.keyboard.down('w')
      await tick(75)
      await page.keyboard.down('a')
      const moving = await read(id, 20)
      const left = await rig(spec)
      await page.keyboard.up('a')
      await page.keyboard.up('w')
      await page.keyboard.down('d')
      await tick(46)
      const right = await rig(spec)
      await page.keyboard.up('d')
      await page.evaluate(() => window.finishCheck())
      if (spec.id === 'formula') {
        assert.ok(Math.max(left.wristTravel, right.wristTravel) < .04, id + ' 握盘时腕部位移过大')
        assert.ok(straight.flexion < .33, id + ' 直行时手腕折角过大')
        assert.ok(Math.max(left.flexion, right.flexion) < .6, id + ' 转向时手腕折角过大')
      }
      for (const pose of [straight, left, right]) {
        assert.ok(pose.alignment > .999, id + ' 腕骨与前臂不对齐')
      }
      for (const pose of [left, right]) {
        assert.ok(pose.angle > .015, id + ' 未转向')
        assert.ok(pose.error < .001, id + ' 转向时手相对握把移动超过 1 mm')
      }
      assert.equal(moving.riding, id, id)
      assert.ok(moving.speed > 1 && moving.odometer > start.odometer + 0.75, id)
      assert.ok(Math.hypot(moving.position[0] - start.position[0], moving.position[2] - start.position[2]) > 0.75, id)
      assert.ok(Math.abs(moving.steer) > 0.01 && Math.abs(Math.sin(moving.yaw - start.yaw)) > 0.01, id)
      await page.keyboard.down('s')
      const braking = await read(id, 30)
      await page.keyboard.up('s')
      assert.ok(braking.speed < moving.speed, id)
      await tick(64)
      await page.keyboard.press('f')
      await tick(1)
      checkPose(await transfer(spec, 238), spec.name + ' 下车')
      const onFoot = await read(id, 1)
      assert.ok(!onFoot.riding && !onFoot.action, id)
      console.log(spec.name, (moving.odometer - start.odometer).toFixed(2), 'm')
    }

    await page.evaluate(() => {
      window.wushan.command({ type: 'visit', p: [97, 0.12, 467], yaw: -2.52, pitch: -0.15 })
    })
    await tick(12)
    const click = async label => {
      await page.getByText(label, { exact: true }).first().click({ timeout: 5000 })
      await tick(10)
    }
    await page.keyboard.press('p')
    await tick(16)
    await click('出行')
    await page.getByRole('button', { name: '全部车辆' }).click()
    await tick(10)
    for (const { name } of vehicles) {
      assert.ok(await page.getByText(name, { exact: true }).count(), name)
    }
    const summoned = vehicles[0]
    const id = idOf(summoned)
    await click(summoned.name)
    const before = await read(id, 1)
    await click('召到身边')
    const after = await read(id, 90)
    assert.ok(after.lastUsed > before.lastUsed && Math.abs(after.yaw + 2.52) < 0.01, id)
    // Reproduce the tight tyre/wall clearance from a fresh parking spot.
    // Keep the old throttle down and hold full steering as reverse engages.
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 90000 })
    const trike = vehicles.find(v => v.id === 'tricycle')
    const [x, y, z] = trike.spot
    const [side, longitudinal] = trike.cabin.entry
    const vehicle = idOf(trike)
    await page.evaluate(p => window.wushan.command({type:'visit', p, yaw:Math.PI/2, pitch:-.21}),
      [x + side, y + .03, z - longitudinal])
    await tick(15)
    await page.keyboard.press('f')
    await tick(192)
    await page.keyboard.down('w')
    const blocked = await read(vehicle, 520)
    assert.equal(blocked.riding, vehicle)
    assert.ok(blocked.odometer > 10 && blocked.speed === 0, '未复现步道前撞停')
    await page.keyboard.down('a')
    await tick(35)
    await page.keyboard.down('s')
    const backing = await read(vehicle, 80)
    await page.keyboard.up('w')
    await page.keyboard.up('a')
    await page.keyboard.up('s')
    assert.ok(backing.speed < -.3 && backing.position[2] < blocked.position[2] - .2, '贴墙打方向时无法倒车')
    assert.deepEqual(errors, [])
    console.log('通过上下车全身骨骼、贴墙倒车、视角回正、头盔、起步、左右转向握把、减速、下车、出行列表和召车检查')
  } finally {
    await browser.close()
  }
}

run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
