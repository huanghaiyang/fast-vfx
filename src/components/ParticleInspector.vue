<template>
  <div>
    <template v-if="tab !== 'unity'">
    <Section title="发射">
      <SliderRow label="速率 / 秒" :model-value="p.emission.rate" :min="0" :max="900" :step="1" :digits="0" @begin="edit" @update:model-value="p.emission.rate = $event" />
      <div class="row2">
        <span class="rl">形状</span>
        <select v-model="p.emission.shape">
          <option value="point">点</option>
          <option value="sphere">球体</option>
          <option value="box">长方体</option>
          <option value="cone">锥形</option>
          <option value="circle">圆面</option>
          <option value="ring">圆环</option>
        </select>
      </div>
      <div class="row2" v-if="p.emission.shape === 'sphere'">
        <span class="rl">表面发射</span>
        <button class="toggle" :class="{ on: p.emission.surface }" @click="p.emission.surface = !p.emission.surface">
          {{ p.emission.surface ? '仅表面' : '球体内部' }}
        </button>
      </div>
      <SliderRow
        v-if="p.emission.shape !== 'box'"
        label="范围"
        keyable
        :keyed="hasTrack('radius')"
        @key="kf('radius')"
        :model-value="live('radius', p.emission.radius)"
        :min="0.01"
        :max="3"
        :step="0.01"
        @begin="edit"
        @update:model-value="setLive('radius', $event, (v) => (p.emission.radius = v))"
      />
      <SliderRow
        v-if="p.emission.shape === 'cone'"
        label="锥角"
        :model-value="p.emission.coneAngle"
        :min="0"
        :max="90"
        :step="0.5"
        :digits="1"
        @begin="edit"
        @update:model-value="p.emission.coneAngle = $event"
      />
      <VecField v-if="p.emission.shape === 'box'" label="尺寸" :model-value="p.emission.size" @begin="edit" @update:model-value="(v) => (p.emission.size = v as any)" />
      <SliderRow
        label="簇"
        keyable
        :keyed="hasTrack('clusters')"
        @key="kf('clusters')"
        :model-value="live('clusters', p.clusters)"
        :min="1"
        :max="12"
        :step="1"
        :digits="0"
        @begin="edit"
        @update:model-value="setLive('clusters', $event, (v) => (p.clusters = Math.round(v)))"
      />
      <SliderRow
        v-if="p.clusters > 1"
        label="簇散布"
        :model-value="p.clusterRadius"
        :min="0"
        :max="3"
        :step="0.01"
        @begin="edit"
        @update:model-value="p.clusterRadius = $event"
      />
      <div class="hint">簇 &gt; 1 时，粒子按簇心分成多团火焰，簇散布控制各簇之间的距离。</div>

      <div class="row2">
        <span class="rl">寿命</span>
        <div class="inline">
          <NumberField :model-value="p.emission.lifetimeMin" :min="0.02" :step="0.05" @begin="edit" @update:model-value="p.emission.lifetimeMin = $event" />
          <span class="tilde">~</span>
          <NumberField :model-value="p.emission.lifetimeMax" :min="0.02" :step="0.05" @begin="edit" @update:model-value="p.emission.lifetimeMax = $event" />
        </div>
      </div>

      <div class="row2">
        <span class="rl">爆发</span>
        <button class="toggle" :class="{ on: p.emission.burst }" @click="p.emission.burst = !p.emission.burst">
          {{ p.emission.burst ? '开启' : '关闭' }}
        </button>
      </div>
      <template v-if="p.emission.burst">
        <SliderRow label="单次数量" :model-value="p.emission.burstCount" :min="1" :max="2000" :step="1" :digits="0" @begin="edit" @update:model-value="p.emission.burstCount = $event" />
        <SliderRow label="间隔 / 秒" :model-value="p.emission.burstInterval" :min="0" :max="4" :step="0.01" @begin="edit" @update:model-value="p.emission.burstInterval = $event" />
      </template>
      <SliderRow label="持续 / 秒" :model-value="p.emission.duration" :min="0" :max="6" :step="0.01" @begin="edit" @update:model-value="p.emission.duration = $event" />
      <div class="hint">持续为 0 表示整段特效期间都发射。</div>
    </Section>

    <Section title="运动">
      <div class="row2">
        <span class="rl">速度</span>
        <div class="inline">
          <NumberField :model-value="p.motion.speedMin" :step="0.05" @begin="edit" @update:model-value="p.motion.speedMin = $event" />
          <span class="tilde">~</span>
          <NumberField :model-value="p.motion.speedMax" :step="0.05" @begin="edit" @update:model-value="p.motion.speedMax = $event" />
        </div>
      </div>
      <VecField label="主方向" :model-value="p.motion.direction" :step="0.05" @begin="edit" @update:model-value="(v) => (p.motion.direction = v as any)" />
      <SliderRow label="扩散角" :model-value="p.motion.spread" :min="0" :max="180" :step="1" :digits="0" @begin="edit" @update:model-value="p.motion.spread = $event" />
      <VecField label="重力" :model-value="p.motion.gravity" :step="0.1" @begin="edit" @update:model-value="(v) => (p.motion.gravity = v as any)" />
      <SliderRow label="阻尼" :model-value="p.motion.damping" :min="0" :max="8" :step="0.02" @begin="edit" @update:model-value="p.motion.damping = $event" />
      <SliderRow label="湍流" :model-value="p.motion.turbulence" :min="0" :max="6" :step="0.02" @begin="edit" @update:model-value="p.motion.turbulence = $event" />
      <SliderRow label="湍流尺度" :model-value="p.motion.turbulenceScale" :min="0.1" :max="8" :step="0.05" @begin="edit" @update:model-value="p.motion.turbulenceScale = $event" />
      <SliderRow label="径向外推" :model-value="p.motion.radial" :min="-4" :max="6" :step="0.02" @begin="edit" @update:model-value="p.motion.radial = $event" />
      <SliderRow label="漩涡" :model-value="p.motion.swirl" :min="-6" :max="6" :step="0.02" @begin="edit" @update:model-value="p.motion.swirl = $event" />
    </Section>

    <Section title="附加速度 / 噪声">
      <label class="chk">
        <input type="checkbox" v-model="p.velOverLife.enabled" @change="edit" />
        <span>生命内附加速度（世界 X / Y / Z）</span>
      </label>
      <div class="block-label">X 轴 m/s</div>
      <CurveEditor :model-value="p.velOverLife.x" @begin="edit" @update:model-value="p.velOverLife.x = $event" />
      <div class="block-label" style="margin-top: 10px">Y 轴 m/s</div>
      <CurveEditor :model-value="p.velOverLife.y" @begin="edit" @update:model-value="p.velOverLife.y = $event" />
      <div class="block-label" style="margin-top: 10px">Z 轴 m/s</div>
      <CurveEditor :model-value="p.velOverLife.z" @begin="edit" @update:model-value="p.velOverLife.z = $event" />
      <div class="hint">直接给每帧位移，与初速无叠加关系；对应 Unity 的 Velocity over Lifetime 三轴曲线。</div>

      <label class="chk" style="margin-top: 10px">
        <input type="checkbox" v-model="p.noise.enabled" @change="edit" />
        <span>分层噪声扰动（Unity Noise）</span>
      </label>
      <SliderRow label="强度" :model-value="p.noise.strength" :min="0" :max="6" :step="0.02" @begin="edit" @update:model-value="p.noise.strength = $event" />
      <SliderRow label="频率" :model-value="p.noise.frequency" :min="0.1" :max="12" :step="0.05" @begin="edit" @update:model-value="p.noise.frequency = $event" />
      <SliderRow label="滚动速度" :model-value="p.noise.scroll" :min="0" :max="6" :step="0.02" @begin="edit" @update:model-value="p.noise.scroll = $event" />
      <SliderRow label="回拉阻尼" :model-value="p.noise.damping" :min="0" :max="2" :step="0.02" @begin="edit" @update:model-value="p.noise.damping = $event" />
      <SliderRow label="倍频层数" :model-value="p.noise.octaves" :min="1" :max="4" :step="1" :digits="0" @begin="edit" @update:model-value="p.noise.octaves = Math.round($event)" />
      <div class="hint">场是空间连续的，多倍频叠加出细碎湍流；阻尼越大粒子越不容易被吹远。</div>
    </Section>

    <Section title="碰撞">
      <label class="chk">
        <input type="checkbox" v-model="p.collide.enabled" @change="edit" />
        <span>与地面碰撞（世界 y = 高度）</span>
      </label>
      <SliderRow label="地面高度" :model-value="p.collide.floor" :min="-2" :max="3" :step="0.01" @begin="edit" @update:model-value="p.collide.floor = $event" />
      <SliderRow label="反弹" :model-value="p.collide.bounce" :min="0" :max="1" :step="0.01" @begin="edit" @update:model-value="p.collide.bounce = $event" />
      <SliderRow label="摩擦保留" :model-value="p.collide.friction" :min="0" :max="1" :step="0.01" @begin="edit" @update:model-value="p.collide.friction = $event" />
      <label class="chk" style="margin-top: 4px">
        <input type="checkbox" v-model="p.collide.kill" @change="edit" />
        <span>撞地直接消失（不反弹）</span>
      </label>
      <div class="hint">反弹速度低于 0.08 m/s 会直接贴地；撞击点也会触发子发射的「触地」条件。</div>
    </Section>

    <Section title="尺寸与颜色">
      <SliderRow
        label="尺寸"
        keyable
        :keyed="hasTrack('size')"
        @key="kf('size')"
        :model-value="live('size', p.sizeBase)"
        :min="0.01"
        :max="4"
        :step="0.01"
        @begin="edit"
        @update:model-value="setLive('size', $event, (v) => (p.sizeBase = v))"
      />
      <div class="block-label">生命内尺寸曲线</div>
      <CurveEditor :model-value="p.sizeCurve" @begin="edit" @update:model-value="p.sizeCurve = $event" />
      <div class="block-label" style="margin-top: 10px">生命内速度倍率曲线</div>
      <CurveEditor
        :model-value="p.speedCurve"
        @begin="edit"
        @update:model-value="p.speedCurve = $event"
      />
      <div class="block-label" style="margin-top: 10px">生命内自旋倍率曲线</div>
      <CurveEditor
        :model-value="p.spinCurve"
        @begin="edit"
        @update:model-value="p.spinCurve = $event"
      />
      <div class="hint">倍率按粒子当前生命进度（0→1）采样，1 = 原始速度 / 角速度；末端拉到 0 可让粒子减速停住。</div>
      <div class="block-label" style="margin-top: 12px">生命内颜色渐变</div>
      <GradientEditor :model-value="p.gradient" @begin="edit" @update:model-value="p.gradient = $event" />
      <SliderRow label="亮度" :model-value="p.brightness" :min="0.1" :max="5" :step="0.02" @begin="edit" @update:model-value="p.brightness = $event" />
    </Section>

    <Section title="旋转 / 拉伸">
      <div class="row2">
        <span class="rl">初始角</span>
        <div class="inline">
          <NumberField :model-value="p.spin.angleMin" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.angleMin = $event" />
          <span class="tilde">~</span>
          <NumberField :model-value="p.spin.angleMax" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.angleMax = $event" />
        </div>
      </div>
      <div class="row2">
        <span class="rl">自旋 °/s</span>
        <div class="inline">
          <NumberField :model-value="p.spin.speedMin" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.speedMin = $event" />
          <span class="tilde">~</span>
          <NumberField :model-value="p.spin.speedMax" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.speedMax = $event" />
        </div>
      </div>
      <SliderRow label="朝向速度" :model-value="p.spin.align" :min="0" :max="1" :step="0.01" @begin="edit" @update:model-value="p.spin.align = $event" />
      <SliderRow label="速度拉伸" :model-value="p.spin.stretch" :min="0" :max="0.2" :step="0.002" :digits="3" @begin="edit" @update:model-value="p.spin.stretch = $event" />
      <div class="hint">拉伸让火花沿运动方向变长；导出 Godot 时退化为速度朝向对齐。</div>
    </Section>

    </template>

    <!-- Unity 侧的真实轨道：AnimationCurve 的四元组 k 帧与 Gradient 的双组键，
         这里只读展示，方便对照 Unity 检视器，不做近似。 -->
    <template v-else>
    <Section v-if="p.overLife && legacy" title="Unity 曲线（只读）">
      <div class="row2">
        <span class="rl">尺寸曲线</span>
        <span class="tb">{{ keysText(p.overLife.size?.keys) }}</span>
      </div>
      <div class="row2">
        <span class="rl">颜色键</span>
        <span class="tb">{{ colorText(p.overLife.color?.colorKeys) }}</span>
      </div>
      <div class="row2">
        <span class="rl">透明度键</span>
        <span class="tb">{{ alphaText(p.overLife.color?.alphaKeys) }}</span>
      </div>
      <div class="row2">
        <span class="rl">自转曲线</span>
        <span class="tb">{{ keysText(p.overLife.rot?.keys) || '区间随机 ' + rotRange(p.overLife.rot) }}</span>
      </div>
      <div class="hint">四元组为「时间 : 值」，括号内是 Unity 的入/出切线；颜色键与透明度键在 Unity 里是两条独立轨道。</div>
    </Section>

    <!-- ============ Unity 属性：对照 Unity 检视器真值；只读字段右侧标注 api 键名 ============ -->
    <div class="unity-props">
      <div class="up-head">Unity 属性</div>
      <div class="hint up-hint">数值直取 Unity api 真值，只读留痕；标「Unity 未启用」的模块在 Unity 里是关的，渲染侧已按 Unity 语义忽略（不是本工具禁用）。</div>

      <!-- Transform -->
      <Section title="变换">
        <VecField
          label="位置"
          :model-value="(p.transform.position as any)"
          @begin="edit"
          @update:model-value="setTransform('position', $event)"
        />
        <div class="api-line">api: localPos</div>
        <VecField
          label="旋转"
          :model-value="(p.transform.rotation as any)"
          @begin="edit"
          @update:model-value="setTransform('rotation', $event)"
        />
        <div class="api-line">api: localRot</div>
        <div class="row2">
          <span class="rl">缩放</span>
          <span class="tb">{{ vecText(p.transform.scale) }}</span>
          <span class="badge ro">派生 · lossyScale</span>
        </div>
        <div class="api-line">api: lossyScale</div>
        <template v-if="uwp">
          <div class="row2">
            <span class="rl">Unity 世界坐标</span>
            <span class="tb">{{ vecText(uwp) }}</span>
          </div>
          <div class="api-line">api: worldPos</div>
        </template>
      </Section>

      <!-- Shape -->
      <Section title="发射形状">
        <template #extra><span v-if="dimShape" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimShape }">
          <div class="row2">
            <span class="rl">形状类型</span>
            <span class="tb">{{ shapeTypeName || 'unsupported' }}</span>
          </div>
          <div class="api-line">api: shape.shapeTypeName</div>
          <template v-if="shapeEnum != null">
            <div class="row2">
              <span class="rl">形状编号</span>
              <span class="tb">{{ shapeEnum }}</span>
            </div>
            <div class="api-line">api: shape.type</div>
          </template>
          <SliderRow
            label="半径"
            :model-value="p.emission.radius"
            :min="0.0001"
            :max="3"
            :step="0.01"
            @begin="edit"
            @update:model-value="setShapeNum('radius', $event)"
          />
          <div class="api-line">api: shape.radius</div>
          <SliderRow
            label="锥角（全顶角）"
            :model-value="p.emission.coneAngle"
            :min="0"
            :max="180"
            :step="0.5"
            :digits="1"
            @begin="edit"
            @update:model-value="setShapeNum('coneAngle', $event)"
          />
          <div class="api-line">api: shape.angle</div>
          <SliderRow
            label="扇形角度"
            :model-value="p.emission.arc ?? 360"
            :min="0"
            :max="360"
            :step="1"
            :digits="1"
            @begin="edit"
            @update:model-value="setShapeNum('arc', $event)"
          />
          <div class="api-line">api: shape.arc</div>
          <template v-if="p.emission.arcMode != null">
            <div class="row2">
              <span class="rl">扇形模式</span>
              <span class="tb">{{ arcModeText(p.emission.arcMode) }}</span>
            </div>
            <div class="api-line">api: shape.arcMode</div>
          </template>
          <SliderRow
            label="半径厚度"
            :model-value="p.emission.radiusThickness ?? 1"
            :min="0"
            :max="1"
            :step="0.01"
            @begin="edit"
            @update:model-value="setShapeNum('radiusThickness', $event)"
          />
          <div class="api-line">api: shape.radiusThickness</div>
          <VecField
            label="形状缩放"
            :model-value="(p.emission.shapeScale ?? [1, 1, 1]) as any"
            @begin="edit"
            @update:model-value="setShapeVec('shapeScale', $event)"
          />
          <div class="api-line">api: shape.scale</div>
          <VecField
            label="形状偏移"
            :model-value="(p.emission.shapePosition ?? [0, 0, 0]) as any"
            @begin="edit"
            @update:model-value="setShapeVec('shapePosition', $event)"
          />
          <div class="api-line">api: shape.position</div>
          <VecField
            label="形状旋转"
            :model-value="(p.emission.shapeRotation ?? [0, 0, 0]) as any"
            @begin="edit"
            @update:model-value="setShapeVec('shapeRotation', $event)"
          />
          <div class="api-line">api: shape.rotation</div>
          <template v-if="p.emission.length != null">
            <div class="row2">
              <span class="rl">长度</span>
              <span class="tb">{{ p.emission.length }}</span>
            </div>
            <div class="api-line">api: shape.length</div>
          </template>
          <template v-if="p.emission.donutRadius != null">
            <div class="row2">
              <span class="rl">圆环半径</span>
              <span class="tb">{{ p.emission.donutRadius }}</span>
            </div>
            <div class="api-line">api: shape.donutRadius</div>
          </template>
        </div>
      </Section>

      <!-- Emission -->
      <Section title="发射">
        <template #extra><span v-if="dimEmission" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimEmission }">
          <label class="chk">
            <input type="checkbox" :checked="modOn('emission')" disabled />
            <span>模块：发射</span>
          </label>
          <div class="api-line">api: modules.emission</div>
          <SliderRow
            label="发射速率（每秒）"
            :model-value="p.emission.rate"
            :min="0"
            :max="2000"
            :step="1"
            :digits="0"
            @begin="edit"
            @update:model-value="p.emission.rate = $event"
          />
          <div class="api-line">api: rateMultiplier</div>
          <label class="chk" style="margin-top: 6px">
            <input type="checkbox" v-model="p.emission.burst" @change="edit" />
            <span>爆发（burst）</span>
          </label>
          <div class="api-line">api: bursts.enabled</div>
          <template v-if="p.emission.burst">
            <SliderRow label="爆发数量" :model-value="p.emission.burstCount" :min="1" :max="2000" :step="1" :digits="0" @begin="edit" @update:model-value="p.emission.burstCount = $event" />
            <div class="api-line">api: bursts[].count.max</div>
          </template>
          <div class="row2">
            <span class="rl">发射率曲线</span>
            <span class="tb">unsupported（探针未落盘 MinMaxCurve）</span>
          </div>
          <div class="block-label" style="margin-top: 8px">bursts</div>
          <table v-if="burstRows.length" class="curve-table">
            <thead><tr><th>t</th><th>count min</th><th>count max</th><th>cycles</th></tr></thead>
            <tbody>
              <tr v-for="(b, i) in burstRows" :key="i">
                <td>{{ f3(b.t) }}</td>
                <td>{{ f3(b.countMin) }}</td>
                <td>{{ f3(b.countMax) }}</td>
                <td>{{ b.cycles }}</td>
              </tr>
            </tbody>
          </table>
          <div v-else class="tb">无 burst</div>
          <div class="api-line">api: bursts[].t / count.min / count.max / cycles</div>
          <div class="row2">
            <span class="rl">粒子寿命</span>
            <div class="inline">
              <NumberField :model-value="p.emission.lifetimeMin" :min="0.02" :step="0.05" @begin="edit" @update:model-value="p.emission.lifetimeMin = $event" />
              <span class="tilde">~</span>
              <NumberField :model-value="p.emission.lifetimeMax" :min="0.02" :step="0.05" @begin="edit" @update:model-value="p.emission.lifetimeMax = $event" />
            </div>
          </div>
          <div class="api-line">api: lifetime.min / lifetime.max</div>
          <div class="row2">
            <span class="rl">最大粒子数</span>
            <span class="tb">{{ p.emission.maxParticles ?? '—' }}</span>
          </div>
          <div class="api-line">api: maxParticles</div>
          <div class="row2">
            <span class="rl">模拟空间</span>
            <span class="tb">{{ simSpaceText(P.simSpace) }}</span>
          </div>
          <div class="api-line">api: simulationSpace</div>
          <div class="row2">
            <span class="rl">发射时长</span>
            <span class="tb">{{ p.emission.duration }}</span>
            <span class="rl">循环</span>
            <span class="tb">{{ p.emission.loop ? 'true' : 'false' }}</span>
          </div>
          <div class="api-line">api: duration / looping</div>
          <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
          <TrackBlock v-for="t in groupTracks('emission')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
        </div>
      </Section>

      <!-- Size -->
      <Section title="初始尺寸" start-collapsed>
        <template #extra><span v-if="dimSize" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimSize }">
          <div class="row2">
            <span class="rl">三维尺寸</span>
            <span class="tb">{{ P.size3D ? 'true' : 'false' }}</span>
          </div>
          <div class="api-line">api: size3D</div>
          <div class="row2">
            <span class="rl">尺寸 X</span>
            <span class="tb">{{ sizeDoc ? f3(sizeDoc.max) : '—' }}</span>
          </div>
          <div class="api-line">api: sizeX.max</div>
          <template v-if="P.size3D">
            <div class="row2">
              <span class="rl">尺寸 Y</span>
              <span class="tb">{{ P.sizeY ?? '—' }}</span>
            </div>
            <div class="api-line">api: sizeY.max</div>
            <div class="row2">
              <span class="rl">尺寸 Z</span>
              <span class="tb">{{ P.sizeZ ?? '—' }}</span>
            </div>
            <div class="api-line">api: sizeZ.max</div>
          </template>
          <div class="row2">
            <span class="rl">曲线模式</span>
            <span class="tb">{{ sizeModeText(sizeDoc?.mode) }}</span>
          </div>
          <div class="api-line">api: size.mode</div>
          <SliderRow
            label="基础尺寸"
            :model-value="p.sizeBase"
            :min="0.01"
            :max="4"
            :step="0.01"
            @begin="edit"
            @update:model-value="p.sizeBase = $event"
          />
          <div class="api-line">api: size.max</div>
          <template v-if="legacy">
            <div class="block-label">生命期尺寸曲线（只读 · 来自 Unity）</div>
            <table v-if="sizeOLKeys.length" class="curve-table">
              <thead><tr><th>t</th><th>v</th><th>in</th><th>out</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in sizeOLKeys" :key="i">
                  <td>{{ f3(k[0]) }}</td>
                  <td>{{ f3(k[1]) }}</td>
                  <td>{{ f3(k[2]) }}</td>
                  <td>{{ f3(k[3]) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="tb">常值（mult {{ sizeOL?.mult ?? 1 }}）</div>
            <div class="api-line">api: sizeOverLifetime.size（回退 overLife.size）</div>
          </template>

          <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
          <TrackBlock v-for="t in groupTracks('size')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
        </div>
      </Section>

      <!-- Color -->
      <Section title="颜色" start-collapsed>
        <template #extra><span v-if="dimColor" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimColor }">
          <div class="row2">
            <span class="rl">初始颜色模式</span>
            <span class="tb">{{ startColorModeText(sc?.mode) }}</span>
          </div>
          <div class="api-line">api: startColor.mode</div>
          <div class="row2">
            <span class="rl">初始颜色下限</span>
            <input type="color" :value="rgbaHex(sc?.min)" @focus="edit" @input="setColorChannel('min', $event)" />
          </div>
          <div class="api-line">api: startColor.min</div>
          <div class="row2">
            <span class="rl">初始颜色上限</span>
            <input type="color" :value="rgbaHex(sc?.max)" @focus="edit" @input="setColorChannel('max', $event)" />
          </div>
          <div class="api-line">api: startColor.max</div>
          <div class="row2" v-if="sc?.max">
            <span class="rl">透明度（上限）</span>
            <span class="tb">{{ aText(sc.max[3]) }}</span>
          </div>
          <div class="api-line" v-if="sc?.max">api: startColor.max[3]</div>
          <template v-if="legacy">
            <div class="block-label">生命期颜色 · RGB 键（只读）</div>
            <table v-if="colorLife?.c?.length" class="curve-table">
              <tbody>
                <tr v-for="(k, i) in colorLife.c" :key="'c' + i">
                  <td>t {{ f3(k[3]) }}</td>
                  <td>rgb({{ Math.round(k[0] * 255) }}, {{ Math.round(k[1] * 255) }}, {{ Math.round(k[2] * 255) }})</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="tb">无颜色键</div>
            <div class="block-label" style="margin-top: 6px">生命期颜色 · 透明度键（只读）</div>
            <table v-if="colorLife?.a?.length" class="curve-table">
              <tbody>
                <tr v-for="(k, i) in colorLife.a" :key="'a' + i">
                  <td>t {{ f3(k[1]) }}</td>
                  <td>a {{ f3(k[0]) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="tb">无透明度键</div>
            <div class="api-line">api: colorOverLifetime.grad.c / grad.a</div>
          </template>
          <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
          <TrackBlock v-for="t in groupTracks('color')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
          <label class="chk" style="margin-top: 8px">
            <input type="checkbox" :checked="!!mat.useramp" disabled />
            <span>材质色带（_USERAMP）</span>
          </label>
          <div class="api-line">api: material._USERAMP</div>
        </div>
      </Section>

      <!-- Rotation -->
      <Section title="旋转" start-collapsed>
        <template #extra><span v-if="dimRot" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimRot }">
          <div class="row2">
            <span class="rl">初始旋转</span>
            <div class="inline">
              <NumberField :model-value="p.spin.angleMin" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.angleMin = $event" />
              <span class="tilde">~</span>
              <NumberField :model-value="p.spin.angleMax" :step="5" :digits="0" @begin="edit" @update:model-value="p.spin.angleMax = $event" />
            </div>
            <span class="badge ro">deg</span>
          </div>
          <div class="api-line">api: startRotation（弧度 → 角度）</div>
          <template v-if="legacy">
            <div class="block-label">生命期旋转（弧度/秒，只读）</div>
            <table v-if="rotOL?.keys?.length" class="curve-table">
              <thead><tr><th>t</th><th>v</th><th>in</th><th>out</th></tr></thead>
              <tbody>
                <tr v-for="(k, i) in rotOL.keys" :key="i">
                  <td>{{ f3(k[0]) }}</td>
                  <td>{{ f3(k[1]) }}</td>
                  <td>{{ f3(k[2]) }}</td>
                  <td>{{ f3(k[3]) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="tb">常值 / 区间随机（mult {{ rotOL?.mult ?? 1 }}）</div>
            <div class="api-line">api: rotationOverLifetime.z</div>
          </template>
          <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
          <TrackBlock v-for="t in groupTracks('rotation')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
          <div class="row2">
            <span class="rl">对齐方式</span>
            <span class="tb">{{ p.render.alignName || '—' }}</span>
          </div>
          <div class="api-line">api: render.alignmentName</div>
          <div class="row2">
            <span class="rl">对齐值</span>
            <span class="tb">{{ p.render.align }}</span>
          </div>
          <div class="api-line">api: render.align</div>
        </div>
      </Section>

      <!-- Velocity -->
      <Section title="生命期速度" start-collapsed>
        <template #extra><span v-if="dimVel" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimVel }">
          <label class="chk">
            <input type="checkbox" :checked="!!vel?.enabled" disabled />
            <span>启用生命期速度</span>
          </label>
          <div class="api-line">api: velocityOverLifetime.enabled</div>
          <div class="row2">
            <span class="rl">坐标空间</span>
            <span class="tb">{{ simSpaceText(vel?.space) }}</span>
          </div>
          <div class="api-line">api: velocityOverLifetime.space</div>
          <template v-if="legacy">
            <div v-for="row in velRows" :key="row.label" class="row2">
              <span class="rl">{{ row.label }}</span>
              <span class="tb">{{ row.text }}</span>
            </div>
            <div class="api-line">api: velocityOverLifetime.linear / orbital / orbitalOffset / radial / speedModifier</div>
          </template>
          <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
          <TrackBlock v-for="t in groupTracks('velocity')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
        </div>
      </Section>

      <!-- Force over Lifetime -->
      <Section title="生命期受力" start-collapsed>
        <template #extra><span v-if="dimForce" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimForce }">
          <TrackBlock v-for="t in groupTracks('force')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
          <div v-if="!groupTracks('force').length" class="tb dimmed">无 Force 轨道</div>
        </div>
      </Section>

      <!-- Limit Velocity over Lifetime -->
      <Section title="限速" start-collapsed>
        <template #extra><span v-if="dimLimit" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimLimit }">
          <TrackBlock v-for="t in groupTracks('limit')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
          <div v-if="!groupTracks('limit').length" class="tb dimmed">无 Limit Velocity 轨道</div>
        </div>
      </Section>

      <!-- Renderer / Textures -->
      <Section title="渲染器 / 贴图" start-collapsed>
        <div class="row2">
          <span class="rl">渲染模式</span>
          <span class="tb">{{ modeLabel(p.render.mode) }}</span>
        </div>
        <div class="api-line">派生：renderer.mode → 内部模式</div>
        <div class="row2">
          <span class="rl">Unity 渲染模式</span>
          <span class="tb">{{ unityModeLabel(p.render.unityMode) }}</span>
        </div>
        <div class="api-line">api: render.mode</div>
        <template v-if="p.render.mesh">
          <div class="row2">
            <span class="rl">网格</span>
            <span class="tb">{{ p.render.mesh }}</span>
          </div>
          <div class="api-line">api: render.mesh</div>
        </template>
        <template v-if="p.render.meshAsset">
          <div class="row2">
            <span class="rl">网格资源</span>
            <span class="tb">{{ p.render.meshAsset }}</span>
          </div>
          <div class="api-line">api: render.meshAsset</div>
        </template>
        <template v-if="boundsText">
          <div class="row2">
            <span class="rl">网格包围盒</span>
            <span class="tb">{{ boundsText }}</span>
          </div>
          <div class="api-line">api: render.meshBounds</div>
        </template>
        <SliderRow
          label="长度缩放"
          :model-value="p.render.lengthScale ?? 1"
          :min="0"
          :max="5"
          :step="0.01"
          @begin="edit"
          @update:model-value="setRenderNum('lengthScale', $event)"
        />
        <div class="api-line">api: render.lengthScale</div>
        <SliderRow
          label="速度缩放"
          :model-value="p.render.velocityScale ?? 0"
          :min="0"
          :max="5"
          :step="0.01"
          @begin="edit"
          @update:model-value="setRenderNum('velocityScale', $event)"
        />
        <div class="api-line">api: render.velocityScale</div>
        <div class="row2">
          <span class="rl">轴心</span>
          <span class="tb">{{ vecText(p.render.pivot ?? [0, 0, 0]) }}</span>
        </div>
        <div class="api-line">api: render.pivot</div>
        <SliderRow
          label="排序偏移"
          :model-value="p.render.sortingFudge ?? 0"
          :min="-100"
          :max="100"
          :step="1"
          :digits="0"
          @begin="edit"
          @update:model-value="setRenderNum('sortingFudge', $event)"
        />
        <div class="api-line">api: render.sortingFudge</div>

        <div class="block-label" style="margin-top: 8px">贴图槽位</div>
        <div v-if="mainTex" class="row2">
          <span class="rl">主贴图</span>
          <span class="tex-name" :class="{ err: mainTex.error }">{{ mainTex.error || mainTex.display }}</span>
        </div>
        <div class="api-line" v-if="mainTex">api: material._MainTex</div>
        <div v-if="alphaTex" class="row2">
          <span class="rl">Alpha 覆盖贴图</span>
          <span class="tex-name" :class="{ err: alphaTex.error }">{{ alphaTex.error || alphaTex.display }}</span>
        </div>
        <div class="api-line" v-if="alphaTex">api: material._AlphaOverride</div>
        <div v-if="noiseTex" class="row2">
          <span class="rl">细节噪声</span>
          <span class="tex-name" :class="{ err: noiseTex.error }">{{ noiseTex.error || noiseTex.display }}</span>
        </div>
        <div class="api-line" v-if="noiseTex">api: material._DetailNoise</div>
        <div v-if="maskTex" class="row2">
          <span class="rl">细节遮罩</span>
          <span class="tex-name" :class="{ err: maskTex.error }">{{ maskTex.error || maskTex.display }}</span>
        </div>
        <div class="api-line" v-if="maskTex">api: material._DetailMask</div>
        <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成），回退显示上方旧摘要</div>
      </Section>

      <!-- Texture Sheet Animation -->
      <Section title="序列帧" start-collapsed>
        <template #extra><span v-if="dimTas" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimTas }">
          <TrackBlock v-for="t in groupTracks('tas')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
          <div v-if="!groupTracks('tas').length" class="tb dimmed">无 TAS 轨道</div>
        </div>
      </Section>

      <!-- Trails -->
      <Section title="拖尾" start-collapsed>
        <template #extra><span v-if="dimTrails" class="badge off">Unity 未启用</span></template>
        <div :class="{ dimmed: dimTrails }">
          <template v-if="trailsRaw">
            <template v-for="f in TRAIL_FIELDS" :key="f.key">
              <div class="row2 trail-row">
                <span class="rl">{{ f.label }}</span>
                <span class="tb" :class="{ 'bool-on': trailsRaw[f.key] === true, 'bool-off': trailsRaw[f.key] === false }">{{ trailFieldText(trailsRaw[f.key]) }}</span>
              </div>
              <div class="api-line">api: trails.{{ f.key }}</div>
            </template>
          </template>
          <div v-else class="tb legacy-note">trails 原始块待数据落地（不造假值）</div>
          <TrackBlock v-for="t in groupTracks('trails')" :key="t.key" :track="t" :extra-note="TRACK_NOTES[t.key]" />
        </div>
      </Section>

      <!-- Modules -->
      <Section title="模块开关" start-collapsed>
        <label class="chk">
          <input type="checkbox" :checked="modOn('emission')" disabled />
          <span>发射</span>
        </label>
        <div class="api-line">api: modules.emission</div>
        <label class="chk">
          <input type="checkbox" :checked="modOn('colorOverLifetime')" disabled />
          <span>生命期颜色</span>
        </label>
        <div class="api-line">api: modules.colorOverLifetime</div>
        <label class="chk">
          <input type="checkbox" :checked="modOn('sizeOverLifetime')" disabled />
          <span>生命期尺寸</span>
        </label>
        <div class="api-line">api: modules.sizeOverLifetime</div>
        <label class="chk">
          <input type="checkbox" :checked="modOn('rotationOverLifetime')" disabled />
          <span>生命期旋转</span>
        </label>
        <div class="api-line">api: modules.rotationOverLifetime</div>
        <label class="chk">
          <input type="checkbox" :checked="modOn('velocityOverLifetime')" disabled />
          <span>生命期速度</span>
        </label>
        <div class="api-line">api: modules.velocityOverLifetime</div>
      </Section>

      <!-- 汇总：当前对象 tracks 全集，按 module 分组，默认折叠，供核对漏字段 -->
      <Section title="全部曲线轨道" start-collapsed>
        <template #extra>
          <span class="badge ro">{{ summaryTotal }} 条 / 有关键帧 {{ keyedCount }} 条</span>
        </template>
        <div v-if="legacy" class="tb legacy-note">旧数据无 tracks（待重生成）</div>
        <template v-else>
          <div v-if="!tracks.length" class="tb">无轨道</div>
          <div v-for="g in summaryGroups" :key="g.module" class="summary-module">
            <div class="block-label">{{ moduleZh(g.module) }}</div>
            <div v-for="t in g.list" :key="t.key" class="row2 summary-row">
              <span class="rl">{{ trackZh(t) }}</span>
              <span class="badge mode">{{ trackShapeZh(t) }}</span>
              <span class="badge" :class="sourceClass(t)">{{ sourceText(t) }}</span>
              <span class="tb summary-key">{{ t.key }}</span>
            </div>
          </div>
          <div class="hint">「常值」是 Unity 里本来就没有 k 帧的 Constant 轨，不是导出缺失；只有 api 字段整体缺失才标 export-missing。</div>
        </template>
      </Section>
    </div>
    </template>

    <template v-if="tab !== 'unity'">
    <Section title="渲染">
      <div class="row2">
        <span class="rl">渲染模式</span>
        <select :value="p.render.mode || 'billboard'" @change="setMode($event)">
          <option value="billboard">贴片（面向相机）</option>
          <option value="stretch">拉伸贴片（沿长度轴，Unity Stretch）</option>
          <option value="mesh">实体几何（碎片/方块）</option>
        </select>
      </div>
      <div class="row2" v-if="p.render.mode === 'mesh'">
        <span class="rl">几何</span>
        <select :value="p.render.meshGeo || 'shard'" @change="setMeshGeo($event)">
          <option value="shard">碎片（四面体）</option>
          <option value="rock">碎石（十二面体）</option>
          <option value="crystal">晶体（八面体）</option>
          <option value="box">方块</option>
        </select>
      </div>
      <div class="hint" v-if="p.render.mode === 'mesh'">实体粒子的颜色来自生命渐变，透明度折进颜色；贴图与序列帧在实体模式下不生效。</div>
      <div class="row2 tex-head">
        <span class="rl">粒子贴图</span>
        <span class="texnow">
          <img class="mini" :src="texThumb" alt="" />
          <b>{{ texName }}</b>
        </span>
      </div>
      <TexturePicker
        :textures="S.doc.textures"
        :model-value="p.render.textureId"
        @pick="edit"
        @update:model-value="p.render.textureId = $event"
      />
      <div class="row2">
        <span class="rl">混合</span>
        <select v-model="p.render.blend">
          <option value="additive">加色 (Additive)</option>
          <option value="alpha">透明 (Alpha)</option>
          <option value="multiply">正片叠底</option>
        </select>
      </div>
      <SliderRow label="数量上限" :model-value="p.render.maxCount" :min="10" :max="8000" :step="10" :digits="0" @begin="edit" @update:model-value="p.render.maxCount = $event" />
      <SliderRow label="不透明度" :model-value="p.render.opacity" :min="0" :max="1" :step="0.01" @begin="edit" @update:model-value="p.render.opacity = $event" />
      <SliderRow label="淡入" :model-value="p.render.fadeIn" :min="0" :max="0.6" :step="0.005" :digits="3" @begin="edit" @update:model-value="p.render.fadeIn = $event" />
      <SliderRow label="淡出" :model-value="p.render.fadeOut" :min="0" :max="1" :step="0.005" :digits="3" @begin="edit" @update:model-value="p.render.fadeOut = $event" />
      <label class="chk" style="margin-top: 8px">
        <input type="checkbox" :checked="!!p.render.flipbook?.enabled" @change="toggleFlip($event)" />
        <span>序列帧贴图（贴图按 cols×rows 等分成动画帧）</span>
      </label>
      <div class="row2" v-if="p.render.flipbook?.enabled">
        <span class="rl">帧格</span>
        <div class="inline">
          <NumberField :model-value="p.render.flipbook.cols" :min="1" :max="16" :step="1" :digits="0" @begin="edit" @update:model-value="p.render.flipbook!.cols = Math.round($event)" />
          <span class="tilde">×</span>
          <NumberField :model-value="p.render.flipbook.rows" :min="1" :max="16" :step="1" :digits="0" @begin="edit" @update:model-value="p.render.flipbook!.rows = Math.round($event)" />
        </div>
      </div>
      <label class="chk" v-if="p.render.flipbook?.enabled">
        <input type="checkbox" v-model="p.render.flipbook.holdLast" @change="edit" />
        <span>随生命进度播放并停在末帧（关掉则按 fps 循环）</span>
      </label>
      <SliderRow
        v-if="p.render.flipbook?.enabled && !p.render.flipbook.holdLast"
        label="播放 fps"
        :model-value="p.render.flipbook.fps"
        :min="1"
        :max="60"
        :step="1"
        :digits="0"
        @begin="edit"
        @update:model-value="p.render.flipbook!.fps = Math.round($event)"
      />
      <div class="hint" v-if="!isFlipTexture">当前贴图「{{ texName }}」不是图集，开序列帧会看到被切碎的单帧；建议先选「序列帧」类贴图。</div>
    </Section>

    <Section title="子发射">
      <div class="sub-head">
        <label class="chk">
          <input type="checkbox" v-model="p.sub.enabled" @change="edit" />
          <span>粒子消亡 / 触地时向另一个对象注入粒子</span>
        </label>
      </div>
      <div class="row2">
        <span class="rl">目标对象</span>
        <select v-model="p.sub.targetId" @change="edit">
          <option value="">— 选择粒子对象 —</option>
          <option v-for="o in otherParticles" :key="o.id" :value="o.id">{{ o.name }}</option>
        </select>
      </div>
      <div class="row2">
        <span class="rl">触发条件</span>
        <select v-model="p.sub.trigger" @change="edit">
          <option value="death">寿命结束</option>
          <option value="ground">触地（y &lt; 0）</option>
        </select>
      </div>
      <SliderRow label="每次数量" :model-value="p.sub.count" :min="1" :max="40" :step="1" :digits="0" @begin="edit" @update:model-value="p.sub.count = Math.round($event)" />
      <SliderRow label="速度继承" :model-value="p.sub.inherit" :min="0" :max="1" :step="0.01" @begin="edit" @update:model-value="p.sub.inherit = $event" />
      <SliderRow label="方向扩散" :model-value="p.sub.spread" :min="0" :max="180" :step="1" :digits="0" @begin="edit" @update:model-value="p.sub.spread = $event" />
      <div class="hint">触地判定为世界 y &lt; 0；目标对象需自己配好发射率/寿命，注入的粒子沿用目标对象的运动与外观参数。</div>
    </Section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ParticleDoc, TrackProperty, CurveTrack, CurveTrackSource } from '../core/types'
import { A, S, pushHistory } from '../core/store'
import { canvasToDataURL } from '../core/textures'
import Section from './ui/Section.vue'
import SliderRow from './ui/SliderRow.vue'
import NumberField from './ui/NumberField.vue'
import VecField from './ui/VecField.vue'
import CurveEditor from './ui/CurveEditor.vue'
import GradientEditor from './ui/GradientEditor.vue'
import TexturePicker from './ui/TexturePicker.vue'
import TrackBlock from './ui/TrackBlock.vue'
import { MODULE_ZH, trackKeyCount, trackShapeZh, trackZh } from '../core/unityLabels'

const props = defineProps<{ p: ParticleDoc; tab?: 'fx' | 'unity' }>()
const tab = computed<'fx' | 'unity'>(() => props.tab || 'fx')
const edit = () => pushHistory()

/* ---------------- Unity 属性：只读真值与派生映射 ---------------- */
// doc 上探针补充的字段（shapeTypeName/size/bursts/velocityOL/modules…）不在 ParticleDoc 类型里，
// 统一走 P 兜底读取；无出处的字段在模板里 v-if 隐藏或标 unsupported。
const P = computed(() => props.p as any)
const modules = computed<Record<string, any>>(() => P.value.modules || {})
const modOn = (k: string) => modules.value[k] !== false
const dimEmission = computed(() => modules.value.emission === false)
const dimShape = computed(() => modules.value.shape === false)
const dimColor = computed(() => modules.value.colorOverLifetime === false)
const dimSize = computed(() => modules.value.sizeOverLifetime === false)
const dimRot = computed(() => modules.value.rotationOverLifetime === false)
const dimVel = computed(() => modules.value.velocityOverLifetime === false)
const dimForce = computed(() => modules.value.forceOverLifetime === false)
const dimLimit = computed(() => modules.value.limitVelocityOverLifetime === false)
const dimTas = computed(() => modules.value.textureSheetAnimation === false)
const dimTrails = computed(() => modules.value.trails === false)

/** Trails 模块原始真值（探针落盘后有值；缺省时面板显示待数据落地，不造假值） */
const trailsRaw = computed<Record<string, any> | null>(() => (P.value.trails && typeof P.value.trails === 'object' ? (P.value.trails as Record<string, any>) : null))
const TRAIL_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'enabled', label: '启用' },
  { key: 'mode', label: '模式' },
  { key: 'ratio', label: '比率' },
  { key: 'ribbonCount', label: '丝带数' },
  { key: 'minVertexDistance', label: '最小顶点距离' },
  { key: 'textureMode', label: '贴图模式' },
  { key: 'textureScale', label: '贴图缩放 [X,Y]' },
  { key: 'worldSpace', label: '世界空间' },
  { key: 'dieWithParticles', label: '随粒子消亡' },
  { key: 'sizeAffectsWidth', label: '尺寸影响宽度' },
  { key: 'sizeAffectsLifetime', label: '尺寸影响寿命' },
  { key: 'inheritParticleColor', label: '继承粒子颜色' },
  { key: 'attachRibbonsToTransform', label: '丝带跟随变换' },
  { key: 'generateLightingData', label: '生成光照数据' }
]
const trailFieldText = (v: any): string => {
  if (v == null) return '—'
  if (typeof v === 'boolean') return v ? '开' : '关'
  if (Array.isArray(v)) return `[${v.map((x) => f3(x)).join(', ')}]`
  return String(v)
}

const uwp = computed<number[] | undefined>(() => P.value.unityWorldPos)
const shapeTypeName = computed<string | null>(() => P.value.shapeTypeName ?? null)
const shapeEnum = computed<number | null>(() => P.value.shapeEnum ?? null)
const sizeDoc = computed<{ mode?: number; min?: number; max?: number } | null>(() => P.value.size || null)
const sc = computed<Record<string, any> | null>(() => P.value.startColor || null)
const mat = computed<Record<string, any>>(() => P.value.mat || {})
const vel = computed<any>(() => P.value.velocityOL || null)
const rotOL = computed<any>(() => P.value.overLife?.rot || null)
const sizeOL = computed<any>(() => P.value.sizeOL || P.value.overLife?.size || null)
const sizeOLKeys = computed<number[][]>(() => sizeOL.value?.keys || [])
const colorLife = computed<{ c: number[][]; a: number[][] } | null>(() => P.value.colorLife || null)

/* ---------------- Unity tracks（只读轨道表，数据只来自 particleDoc.tracks） ---------------- */
// 分组 → 轨道 key 映射（契约冻结，key 名不可改）。Shape 分组不挂轨道。
const TRACK_GROUPS: Array<{
  id: 'size' | 'color' | 'rotation' | 'velocity' | 'force' | 'limit' | 'emission' | 'tas' | 'trails' | 'renderer'
  keys: string[]
}> = [
  {
    id: 'size',
    keys: ['sizeOL', 'sizeOLAxes.x', 'sizeOLAxes.y', 'sizeOLAxes.z', 'startSize', 'startSize.x', 'startSize.y', 'startSize.z']
  },
  { id: 'color', keys: ['colorOL', 'startColor'] },
  {
    id: 'rotation',
    keys: ['rotOL', 'rotationOL.x', 'rotationOL.y', 'rotationOL.z', 'startRotation', 'startRotation.x', 'startRotation.y', 'startRotation.z']
  },
  {
    id: 'velocity',
    keys: [
      'velocityOL.x', 'velocityOL.y', 'velocityOL.z',
      'velocityOL.orbitalX', 'velocityOL.orbitalY', 'velocityOL.orbitalZ',
      'velocityOL.orbitalOffsetX', 'velocityOL.orbitalOffsetY', 'velocityOL.orbitalOffsetZ',
      'velocityOL.radial', 'velocityOL.speedModifier'
    ]
  },
  {
    id: 'force',
    keys: ['forceOL.space', 'forceOL.randomized', 'forceOL.x', 'forceOL.y', 'forceOL.z']
  },
  {
    id: 'limit',
    keys: [
      'limitVelocityOL.dampen', 'limitVelocityOL.separateAxes',
      'limitVelocityOL.limitX', 'limitVelocityOL.limitY', 'limitVelocityOL.limitZ',
      'limitVelocityOL.drag',
      'limitVelocityOL.multiplyDragByParticleSize', 'limitVelocityOL.multiplyDragByParticleVelocity',
      'limitVelocityOL'
    ]
  },
  { id: 'emission', keys: ['rate', 'rateMultiplier', 'rateOverTime', 'rateOverDistance', 'lifetime', 'startSpeed', 'gravity', 'gravityCurve'] },
  {
    id: 'tas',
    keys: ['tas.frameOverTime', 'tas.cycleCount', 'tas.rowMode', 'tas.rowIndex', 'tas.numTilesX', 'tas.numTilesY', 'tas.fps', 'tas.speedRange', 'tas.startFrame']
  },
  {
    id: 'trails',
    keys: ['trails.lifetime', 'trails.widthOverTrail', 'trails.colorOverTrail', 'trails.colorOverLifetime']
  },
  { id: 'renderer', keys: [] }
]

/** 轨道附加标注（只读说明，不落数据线） */
const TRACK_NOTES: Record<string, string> = {
  'limitVelocityOL.dampen': '每秒速度衰减系数',
  'tas.cycleCount': '循环次数',
  'tas.frameOverTime': '帧索引：按生命周期进度映射到序列帧编号',
  'tas.rowMode': 'Random / Index / None'
}

const tracks = computed<CurveTrack[]>(() => (Array.isArray(P.value.tracks) ? P.value.tracks : []))
/** 旧 effects 未落 tracks 字段：回退旧摘要，不造 k 帧 */
const legacy = computed(() => !Array.isArray(P.value.tracks))
const trackMap = computed(() => new Map(tracks.value.map((t) => [t.key, t])))
const groupTracks = (id: string): CurveTrack[] => {
  const cfg = TRACK_GROUPS.find((g) => g.id === id)
  if (!cfg) return []
  return cfg.keys.map((k) => trackMap.value.get(k)).filter((t): t is CurveTrack => !!t)
}

const SOURCE_TEXT: Record<CurveTrackSource, string> = {
  api: 'api',
  derived: '派生',
  'export-missing': '导出缺失（api keys 空）'
}
const sourceText = (t: CurveTrack) => SOURCE_TEXT[t.source] || t.source
function sourceClass(t: CurveTrack): string {
  if (t.source === 'derived') return 'src-derived'
  if (t.source === 'export-missing') return 'src-missing'
  return 'src-api'
}

/** 汇总组：按 module 分组列出 tracks 全集，供核对漏字段 */
const summaryGroups = computed(() => {
  const by = new Map<string, CurveTrack[]>()
  for (const t of tracks.value) {
    const key = t.module || '其他'
    const arr = by.get(key) || []
    arr.push(t)
    by.set(key, arr)
  }
  return [...by.entries()].map(([module, list]) => ({
    module,
    list,
    missing: list.filter((x) => x.source === 'export-missing').length
  }))
})
const summaryTotal = computed(() => tracks.value.length)
/** 真正带关键帧的轨数：常量轨在 Unity 里 legit 没有 k 帧，不计入"有帧"也不叫缺失 */
const keyedCount = computed(() => tracks.value.filter((t) => trackKeyCount(t) > 0).length)
const moduleZh = (m: string) => MODULE_ZH[m] || m

const burstRows = computed<Array<{ t: number; countMin: number; countMax: number; cycles: number }>>(() => {
  const b = P.value.bursts
  if (Array.isArray(b) && b.length) return b
  if (P.value.emission?.burst && (P.value.emission.burstCount ?? 0) > 0) {
    return [{ t: P.value.emission.burstTime ?? 0, countMin: 0, countMax: P.value.emission.burstCount ?? 0, cycles: 1 }]
  }
  return []
})

const f3 = (v: any) => (Number.isFinite(Number(v)) ? Number(Number(v).toFixed(3)) : '—')
function vecText(v: number[] | undefined | null): string {
  if (!Array.isArray(v)) return '—'
  return `[${v.map((x) => f3(x)).join(', ')}]`
}
function rgbaHex(a?: number[] | null): string {
  if (!a || a.length < 3) return '#ffffff'
  const c = (i: number) => Math.round(Math.min(1, Math.max(0, Number(a[i]) || 0)) * 255).toString(16).padStart(2, '0')
  return `#${c(0)}${c(1)}${c(2)}`
}
const aText = (a?: number) => (a == null ? '—' : f3(a))

const SIZE_MODES = ['Constant', 'Curve', 'TwoCurves', 'TwoConstants']
const sizeModeText = (m?: number) => (m == null ? '—' : SIZE_MODES[m] ?? `mode ${m}`)
const ARC_MODES = ['Random', 'Loop', 'Ping-Pong', 'BurstSpread']
const arcModeText = (m?: number | null) => (m == null ? '—' : ARC_MODES[m] ?? `mode ${m}`)
const SIM_SPACES = ['World', 'Local', 'Custom']
const simSpaceText = (s?: number) => (s == null ? '—' : SIM_SPACES[s] ?? String(s))
const COLOR_MODES = ['Color', 'Gradient', 'TwoColor', 'TwoGradient', 'RandomColor']
const startColorModeText = (m?: number) => (m == null ? '—' : COLOR_MODES[m] ?? `mode ${m}`)

function curveText(ch: any): string {
  if (!ch) return '—'
  if (Array.isArray(ch.keys) && ch.keys.length) return `曲线 ×${ch.keys.length}`
  if (ch.mode === 2 || ch.mode === 3) return `随机 ${f3(ch.min)} ~ ${f3(ch.max)}`
  return `常值 ${f3(ch.max)}`
}

const velRows = computed(() => {
  const v = vel.value
  if (!v) return []
  const cols: Array<[string, string]> = [
    ['linearX', 'x'], ['linearY', 'y'], ['linearZ', 'z'],
    ['orbitalX', 'orbitalX'], ['orbitalY', 'orbitalY'], ['orbitalZ', 'orbitalZ'],
    ['orbitalOffsetX', 'orbitalOffsetX'], ['orbitalOffsetY', 'orbitalOffsetY'], ['orbitalOffsetZ', 'orbitalOffsetZ'],
    ['radial', 'radial'], ['speedModifier', 'speedModifier']
  ]
  return cols.map(([label, key]) => ({ label, text: curveText(v[key]) }))
})

const boundsText = computed(() => {
  const b = props.p.render.meshBounds
  if (!b) return null
  const size = b.worldSize || b.size
  return size ? `size ${vecText(size)}` : null
})

function texSlot(opts: { name?: string | null; id?: string | null }) {
  const name = opts.name || null
  const id = opts.id || null
  const t = id ? S.doc.textures.find((x) => x.id === id) : null
  const builtin = t?.gen === 'builtin' || (!!name && /^Default-/i.test(name))
  if (!name && !id && !t) return null
  let display = t?.name || name || ''
  if (builtin) display = `builtin:${name || t?.name || 'Default-Particle'}`
  const missing = !t && !builtin
  const error = P.value.textureError || (missing ? '缺图：未找到贴图' : null)
  return { display, builtin, missing, error }
}
const mainTex = computed(() => texSlot({ name: mat.value.mainTexName, id: props.p.render.textureId }))
const alphaTex = computed(() => texSlot({ name: mat.value.alphaTexName, id: mat.value.alphaTexId }))
const noiseTex = computed(() => texSlot({ name: mat.value.detailNoiseName, id: mat.value.distortTexId }))
const maskTex = computed(() => texSlot({ name: mat.value.detailMask, id: null }))

/* 可编辑字段：先 pushHistory 再写回 props.p（与既有面板同一路径） */
function setTransform(key: 'position' | 'rotation', v: number[]) {
  edit()
  props.p.transform[key] = v as any
}
function setShapeVec(key: 'shapeScale' | 'shapePosition' | 'shapeRotation', v: number[]) {
  edit()
  P.value.emission[key] = v
}
function setShapeNum(key: 'radius' | 'coneAngle' | 'arc' | 'radiusThickness', v: number) {
  edit()
  P.value.emission[key] = v
}
function setRenderNum(key: 'lengthScale' | 'velocityScale' | 'sortingFudge', v: number) {
  edit()
  P.value.render[key] = v
}
function setColorChannel(channel: 'min' | 'max', e: Event) {
  edit()
  const hex = (e.target as HTMLInputElement).value
  const n = parseInt(hex.slice(1), 16)
  const arr = sc.value?.[channel]
  if (!Array.isArray(arr)) return
  arr[0] = ((n >> 16) & 255) / 255
  arr[1] = ((n >> 8) & 255) / 255
  arr[2] = (n & 255) / 255
}

// Unity 原生轨道的只读格式化（四元组 [t, v, in, out]）
function keysText(keys?: number[][]) {
  if (!keys || !keys.length) return '常值'
  return keys
    .map((k) => `${Number(k[0]).toFixed(3)}→${Number(k[1]).toFixed(3)}${k[2] || k[3] ? `(${Number(k[2]).toFixed(2)}/${Number(k[3]).toFixed(2)})` : ''}`)
    .join('  ')
}
function colorText(keys?: number[][]) {
  if (!keys || !keys.length) return '常值'
  return keys
    .map((k) => `t${Number(k[3]).toFixed(2)} rgb(${Math.round(k[0] * 255)},${Math.round(k[1] * 255)},${Math.round(k[2] * 255)})`)
    .join('  ')
}
function alphaText(keys?: number[][]) {
  if (!keys || !keys.length) return '常值'
  return keys.map((k) => `t${Number(k[1]).toFixed(2)} a${Number(k[0]).toFixed(2)}`).join('  ')
}
function rotRange(rot?: { mode: number; keys: number[][]; mult: number } | null) {
  const keys = rot?.keys || []
  if (!keys.length) return '±0'
  return keys.map((k) => `[${Number(k[1]).toFixed(2)}, ${Number(k[2]).toFixed(2)}]`).join(' ')
}

function hasTrack(prop: TrackProperty) {
  return S.doc.tracks.some((t) => t.targetId === props.p.id && t.property === prop)
}
function kf(prop: TrackProperty) {
  A.addKeyframe(prop, props.p.id)
}

/** 面板显示当前播放头的生效值：有关键帧轨道就在轨道上采样，否则读对象本身 */
function live(prop: TrackProperty, fallback: number) {
  if (!hasTrack(prop)) return fallback
  const v = A.valueAtTime(props.p.id, prop, S.time)
  return typeof v === 'number' ? v : fallback
}

/** 有关键帧轨道时，改值写到当前帧，避免被轨道覆盖而看起来「调了没反应」 */
function setLive(prop: TrackProperty, v: number, apply: (v: number) => void) {
  const rounded = prop === 'clusters' ? Math.round(v) : v
  if (A.writeTrackValue(prop, props.p.id, rounded)) return
  apply(rounded)
}

const texName = computed(() => S.doc.textures.find((x) => x.id === props.p.render.textureId)?.name || '未选择')

const texThumb = computed(() => {
  const t = S.doc.textures.find((x) => x.id === props.p.render.textureId)
  if (!t) return ''
  if (t.dataUrl) return t.dataUrl
  return canvasToDataURL(t.gen, t.params, 64)
})

const otherParticles = computed(() =>
  S.doc.objects.filter((o): o is ParticleDoc => o.kind === 'particles' && o.id !== props.p.id)
)

const isFlipTexture = computed(() => {
  const t = S.doc.textures.find((x) => x.id === props.p.render.textureId)
  return !!t && (t.gen === 'flip' || (t.id || '').startsWith('tex_flip'))
})

function setMode(e: Event) {
  edit()
  props.p.render.mode = (e.target as HTMLSelectElement).value as 'billboard' | 'mesh' | 'stretch'
}

// r269：Unity 属性页里这两个模式以前直接打英文 / 原始数字，拉伸层（renderMode=1）被显示成
// 「billboard / 1」，看不出是 StretchedBillboard。这里统一转中文，且保留 Unity 原枚举名。
const MODE_LABEL: Record<string, string> = {
  billboard: '贴片（面向相机）',
  stretch: '拉伸贴片（沿长度轴）',
  horizontal: '水平贴地',
  vertical: '竖直竖牌',
  mesh: '实体几何'
}
const UNITY_MODE_LABEL: Record<number, string> = {
  0: '贴片 Billboard',
  1: '拉伸贴片 StretchedBillboard',
  2: '水平贴地 HorizontalBillboard',
  3: '竖直竖牌 VerticalBillboard',
  4: '网格 Mesh',
  5: '不渲染 None'
}
function modeLabel(m: any) {
  return MODE_LABEL[String(m)] || (m ? String(m) : '—')
}
function unityModeLabel(m: any) {
  return UNITY_MODE_LABEL[Number(m)] || (m === undefined || m === null ? '—' : String(m))
}

function setMeshGeo(e: Event) {
  edit()
  props.p.render.meshGeo = (e.target as HTMLSelectElement).value as any
}

function toggleFlip(e: Event) {  edit()
  const on = (e.target as HTMLInputElement).checked
  if (!props.p.render.flipbook) {
    props.p.render.flipbook = { enabled: on, cols: 4, rows: 4, holdLast: true, fps: 20 }
  } else {
    props.p.render.flipbook.enabled = on
  }
  // 打开时如果当前不是图集，自动切到序列帧贴图，避免用户看到被切碎的画面
  if (on && !isFlipTexture.value) props.p.render.textureId = 'tex_flip'
}
</script>

<style scoped>
.sub-head {
  margin-bottom: 6px;
}
.chk {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11.5px;
  color: var(--dim);
  line-height: 1.45;
}
.chk input {
  margin-top: 2px;
  accent-color: #f4772a;
}
.tb {
  font: 11px/1.5 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim);
  word-break: break-all;
}
.unity-props {
  border-top: 1px solid var(--line-soft);
}
.up-head {
  padding: 8px 12px;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: #b9c0d4;
  font-weight: 600;
}
.api-line {
  font: 10px/1.4 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim-2);
  margin: 1px 0 6px 96px;
}
/* Trails 原始字段行：长标签允许换行，标签占满剩余宽度、值列不收缩，避免标签与值重叠吞字 */
.trail-row {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  align-items: baseline;
}
.trail-row .rl {
  flex: 1 1 auto;
  white-space: normal;
  overflow-wrap: anywhere;
}
.trail-row .tb {
  flex: 0 0 auto;
  margin-left: 8px;
  text-align: right;
}
.trail-row .bool-on {
  color: var(--accent);
}
.trail-row .bool-off {
  color: var(--dim-2);
}
.badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  white-space: nowrap;
}
.badge.ro {
  color: var(--dim-2);
  background: var(--line-soft);
}
.badge.off {
  color: #ff7a7a;
  background: rgba(255, 80, 80, 0.12);
}
.dimmed {
  opacity: 0.45;
  pointer-events: none;
}
.curve-table {
  width: 100%;
  border-collapse: collapse;
  font: 10.5px/1.5 ui-monospace, 'Cascadia Mono', Consolas, monospace;
  color: var(--dim);
  margin: 4px 0;
}
.curve-table th,
.curve-table td {
  text-align: left;
  padding: 2px 6px;
  border-bottom: 1px solid var(--line-soft);
}
.tex-name {
  color: var(--dim);
  font-size: 11px;
  word-break: break-all;
}
.tex-name.err {
  color: #ff6b6b;
}
.legacy-note {
  color: var(--dim-2);
  margin: 6px 0;
}
.summary-module {
  margin: 6px 0;
}
.summary-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.summary-key {
  margin-left: auto;
}
</style>
