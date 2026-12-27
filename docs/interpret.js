const interpretations = {
  identity: {
    1: [
      'A frozen film never gains energy, but it also misses the energy lost to damping in each interval.',
      '薄膜保持初态，能量自然不会回升，但也看不到阻尼在各个时段带来的能量损失。'
    ],
    2: [
      'Holding every spin still conserves energy while leaving no motion along the initial torque.',
      '自旋保持静止，能量确实守恒，但沿初始转矩方向的运动也随之消失了。'
    ],
    3: [
      'The direct and restarted paths agree perfectly because neither ever leaves the initial state.',
      '直接预测和中途重启完全吻合，因为两条路径始终都停在初态。'
    ],
    4: [
      'Repeating the same starting direction gives zero mean displacement and zero spread, so both drift and diffusion are missing.',
      '每次都返回同一个初始方向，平均位移和样本离散程度都为零，漂移和扩散也就都消失了。'
    ],
    5: [
      'Keeping every spin on the x axis gives the right zero-field mean, but there are no fluctuations or response to a field.',
      '自旋始终沿 x 轴，零场下的纵向均值恰好正确，可是既没有热涨落，也没有外场响应。'
    ],
    6: [
      'Starting at either pole leaves the predicted longitudinal magnetization at full strength even as the thermal reference relaxes.',
      '无论从哪个极点出发，预测的纵向磁化都保持饱和，而热参考解的磁化强度已经开始衰减。'
    ],
    7: [
      'The initial Bloch wall has no x component, so copying it misses the edge tilt induced by DMI.',
      '初始布洛赫壁的磁化没有 x 分量，照搬初态就看不到 DMI 引起的边缘倾斜。'
    ],
    8: [
      'The wall is easy to locate, but its width stays at the initial value even when the material anisotropy changes.',
      '壁心很容易找到，但材料的各向异性变了，预测的壁宽仍然停在初始值。'
    ],
    9: [
      'The center stays fixed under both field directions, so the inferred mobility is zero.',
      '正反两个方向的外场都没能移动壁心，因此测得的迁移率为零。'
    ]
  },
  applied_field: {
    1: [
      'Spins damp toward the applied field independently, yet the total film energy rises too much once exchange and demagnetization are included.',
      '各个自旋在阻尼作用下独立转向外场，但把交换能和退磁能也算进去后，薄膜总能量的回升超过了容差。'
    ],
    2: [
      'Precession around the applied field alone misses the initial torque pattern across the film, and the full energy drifts too far.',
      '只绕外场进动时，自旋沿局域初始转矩方向的位移与参考解不符，薄膜总能量的漂移也超出了容差。'
    ],
    3: [
      'Two short rotations agree with one long rotation, yet the amount of change from the initial film usually misses the reference.',
      '把一次长时间旋转拆成两段，结果仍然吻合，但薄膜偏离初态的程度通常与参考解相差很大。'
    ],
    4: [
      'The applied field captures the short-time mean drift, but identical noise-free draws give no diffusion.',
      '外场给出了准确的短时平均漂移，但没有热噪声，每次采样结果都一样，扩散也就为零。'
    ],
    5: [
      'Without thermal noise the spin aligns too strongly with the field and shows no spread at zero field.',
      '缺少热噪声时，自旋对外场的响应过强，零场下的样本也全都重合。'
    ],
    6: [
      'With no applied field or thermal noise, the spin stays at its starting pole regardless of the barrier height.',
      '这里外场为零，模型又没有热噪声，因此无论能垒多高，自旋都停在出发的极点。'
    ],
    7: [
      'At zero applied field the edge spins stay put because this model omits the DMI boundary torque.',
      '这个模型没有计入 DMI 产生的边界转矩，外场为零时边缘自旋就保持原样。'
    ],
    8: [
      'At zero field the wall keeps its starting width because the model omits the competition between exchange and anisotropy.',
      '模型没有考虑交换作用和各向异性之间的竞争，零场下的畴壁就一直保持初始宽度。'
    ],
    9: [
      'Independent spins can shift the apparent wall center as they turn, but the resulting mobility misses the reference for a coupled wall.',
      '各个自旋独立转动也能使壁心位置改变，但由此算出的迁移率与自旋相互耦合的畴壁相差很大。'
    ]
  },
  uniform_film: {
    1: [
      'Replacing the film with its average direction erases the initial texture, and the predicted energy losses miss the reference even when energy barely rises.',
      '用平均方向代表整片薄膜会抹去初始磁化纹理，即使能量几乎没有回升，各时段的能量损失也与参考解不符。'
    ],
    2: [
      'A single spin feels the planar demagnetizing field but cannot follow the different local torques across a finite film.',
      '单个自旋能感受到平面薄膜的退磁场，却无法同时跟随有限薄膜各处不同的局域转矩。'
    ],
    3: [
      'Restarting preserves the uniform spin trajectory, but both paths have already discarded the spatial structure of the initial film.',
      '中途重启能接上单个自旋的轨迹，但两条路径从一开始就丢掉了薄膜的空间结构。'
    ]
  },
  thermal_llg: {
    4: [
      'With independent thermal kicks, the simulated spins reproduce both the mean drift and the rate at which the cloud of directions spreads.',
      '给每条轨迹施加独立的热扰动后，模拟既再现了平均漂移，也再现了自旋方向逐渐散开的速率。'
    ],
    5: [
      'In this sample the zero-field fluctuations and the response to a weak field agree with the equilibrium prediction within sampling uncertainty.',
      '这次随机模拟中，零场涨落和弱场响应都在抽样容差内与平衡理论相符。'
    ],
    6: [
      'With anisotropy and thermal noise included, the mean magnetization from each pole agrees with Brown’s prediction at both observation times.',
      '计入各向异性和热噪声后，从两个极点出发得到的平均磁化在两个观测时刻都与布朗方程的预测相符。'
    ]
  },
  rigid_wall: {
    7: [
      'This model treats the edges independently, and its tilt errors exceed tolerance only at the lowest effective anisotropy tested.',
      '模型把两端的边缘倾斜分开计算，只有在所测的最低有效各向异性下，倾斜误差才超过容差。'
    ],
    8: [
      'Balancing exchange and effective anisotropy gives a good estimate of the relaxed core width here, even without modeling how it relaxes.',
      '只用交换作用与有效各向异性的平衡，就能较好地估计这里的稳态壁宽，即使模型跳过了弛豫过程。'
    ],
    9: [
      'Steady low-field motion captures the measured change in velocity when the field reverses, though the model skips the initial transient.',
      '弱场下匀速运动的近似能再现外场反向时的速度变化，尽管模型跳过了起始阶段的瞬态运动。'
    ]
  }
};
