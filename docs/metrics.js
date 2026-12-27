const componentGuide = {
  loss_profile: [
    'Energy loss by interval', '分段能量损失',
    'Compare the energy lost in each of the four intervals from 0 to 500 ps. Sum the absolute differences and divide by the total reference loss. Early and late errors cannot cancel.',
    '将 0 到 500 ps 分为四段，逐段比较预测与参考的能量损失。把各段差值的绝对值相加，再除以参考总损失，避免前后时段的偏差相互抵消。',
    'percent'
  ],
  rise: [
    'Largest energy increase', '最大能量回升',
    'With damping and a fixed field, the film should dissipate energy. Take the largest increase in reduced energy between consecutive observations, including the initial state. If no increase occurs, the value is zero.',
    '在恒定外场下，阻尼使薄膜耗散能量。从初态开始，逐段检查约化能量，取相邻观测间最大的回升量。若各段能量都未上升，则记为零。',
    'energy'
  ],
  projection: [
    'Motion along the initial torque', '沿初始转矩的运动',
    'At 5 and 50 ps, project each cell’s change in magnetization onto its initial torque and average over the film. The relative Euclidean error of the two signed readings captures both the direction and the extent of precession.',
    '在 5 和 50 ps，将每个格点的磁化变化投影到初始转矩上，再对薄膜取空间平均。把两个带符号的读数组成向量，求它与参考向量之差的模，再除以参考向量的模。',
    'percent'
  ],
  'G2.drift': [
    'Undamped energy drift', '无阻尼能量漂移',
    'Without damping, the film should conserve energy. Compare the reduced energy at every observation through 500 ps with its initial value and take the largest absolute change.',
    '关闭阻尼后，薄膜能量应守恒。将截至 500 ps 各观测时刻的约化能量与初值比较，取变化量的最大绝对值。',
    'energy'
  ],
  mid: [
    'Midpoint decorrelation', '中点去相关量',
    'At 250 ps, measure how far the first prediction has moved from the initial field. Subtract the spatial mean of the initial and predicted spin dot products from one, then take the absolute relative error against the midpoint reference.',
    '用 250 ps 的首次预测衡量磁化偏离初态的程度。逐格计算初始与预测自旋的点积，用 1 减去点积的空间平均值，再与中点参考值比较，取相对误差的绝对值。',
    'percent'
  ],
  direct: [
    'Direct endpoint decorrelation', '直接预测的终态去相关量',
    'Predict 500 ps in one call. For each draw, measure the loss of alignment with the initial field. Divide the root mean square deviation from the direct reference by that reference value.',
    '从初态一次预测到 500 ps，逐次计算终态相对初态的去相关量。求它与直接演化参考值之间的均方根误差，再除以该参考值。',
    'percent'
  ],
  restarted: [
    'Restarted endpoint decorrelation', '重启预测的终态去相关量',
    'Use the normalized 250 ps prediction as the next initial state and advance another 250 ps. Measure decorrelation from the original field and divide the root mean square error by the restarted reference value.',
    '将 250 ps 的预测场逐格单位化，用它再向前演化 250 ps。计算终态相对最初磁化场的去相关量，求与重启参考值之间的均方根误差，再除以该参考值。',
    'percent'
  ],
  closure: [
    'Direct and restarted path agreement', '两条路径的闭合误差',
    'Subtract the mean restarted decorrelation from the mean direct decorrelation. Remove the same gap in the reference calculation, then divide the absolute residual by the direct reference decorrelation.',
    '用直接预测的平均去相关量减去重启预测的平均去相关量。再扣除参考计算中两条路径的差值，取绝对值并除以直接演化的参考去相关量。',
    'percent'
  ],
  'G4.drift': [
    'Drift velocity in the tangent plane', '切平面漂移速度',
    'From +y, divide the mean x and z displacements by elapsed time. Average the velocities at 25, 50 and 100 fs with weights 1, 2 and 4. Divide the magnitude of the velocity error by the theoretical initial speed.',
    '从 +y 方向出发，用 x、z 方向的平均位移除以时长。在 25、50、100 fs 分别取权重 1、2、4 求平均速度，将速度偏差的模除以理论初速度的模。',
    'percent'
  ],
  diffusion: [
    'Rotational diffusion coefficient', '旋转扩散系数',
    'Thermal fluctuations spread the spins around their mean. At each of the three short times, divide the sum of the x and z sample variances by four times the elapsed time. Compare the equal-weight average with the theoretical diffusivity using absolute relative error.',
    '热涨落使自旋在平均方向附近散开。在三个短时刻，分别将 x、z 分量的样本方差之和除以四倍时长。取三次估计的算术平均值，将它与理论值的绝对偏差除以理论扩散系数。',
    'percent'
  ],
  zero_mean: [
    'Zero-field magnetization bias', '零场磁化偏差',
    'At zero applied field and zero barrier, neither pole is favored. The absolute mean of the longitudinal spin component at 250 ps measures any remaining directional bias.',
    '零外场、无势垒时，两极在平衡态下等价。取 250 ps 时纵向自旋分量平均值的绝对值，衡量是否残留方向偏好。',
    'number'
  ],
  variance: [
    'Zero-field fluctuation variance', '零场涨落方差',
    'At equilibrium, uniformly oriented unit spins have longitudinal variance 1/3. Measure the absolute difference between the unbiased sample variance at zero field and 1/3.',
    '平衡态下，方向均匀分布的单位自旋，其纵向分量方差为 1/3。计算零场样本的无偏方差，取它与 1/3 之差的绝对值。',
    'number'
  ],
  susceptibility: [
    'Magnetic susceptibility', '磁化率',
    'Measure how the mean longitudinal spin responds to a small applied field. Subtract the mean at reduced field −0.2 from the mean at +0.2 and divide by 0.4. Take the absolute difference from the Langevin prediction at the same fields.',
    '磁化率反映平均纵向磁化对弱外场的响应。用约化场 +0.2 和 −0.2 下的纵向均值之差除以 0.4，取所得斜率与朗之万函数在相同场强下给出的斜率之差的绝对值。',
    'number'
  ],
  fluctuation_response: [
    'Fluctuation–response relation', '涨落与响应的关系',
    'Equilibrium fluctuations predict the weak-field response. Subtract the zero-field variance from the measured susceptibility, correct for the theoretical difference at finite field spacing and take the absolute residual.',
    '平衡涨落决定弱场响应。用实测磁化率减去零场方差，再扣除有限场间隔带来的理论差值，取剩余偏差的绝对值。',
    'number'
  ],
  positive: [
    'Relaxation from the positive pole', '从正极出发的弛豫',
    'Starting at +z, the mean longitudinal spin shows how much of the initial alignment remains. Take its absolute difference from the mean predicted by Brown’s equation at the same barrier and time.',
    '从 +z 极出发，纵向自旋均值反映初始取向保留了多少。将它与相同势垒、相同时刻下布朗方程给出的均值比较，取差值的绝对值。',
    'number'
  ],
  negative: [
    'Relaxation from the negative pole', '从负极出发的弛豫',
    'Starting at −z, reverse the sign of the mean longitudinal spin to measure alignment with the starting pole. By symmetry the target is the same as for +z. Take the absolute difference from that Brown-equation mean.',
    '从 −z 极出发，将纵向自旋均值反号，表示沿起始方向保留的磁化。由于两极对称，参考值与从正极出发时相同。取反号后的均值与布朗方程参考值之差的绝对值。',
    'number'
  ],
  edge: [
    'Signed edge canting', '带符号的边缘倾斜',
    'Interfacial DMI tilts spins at the two ends. Extrapolate the x component to each boundary from the nearest two cells, account for the local polarity and opposite boundary directions, and take the larger absolute error.',
    '界面 DMI 使两端的自旋发生偏转。由每端最靠近边界的两个格点外推 x 分量，按局部极性和两端相反的法向校正符号，再取两端绝对误差中的较大值。',
    'number'
  ],
  width: [
    'Fitted domain-wall width', '畴壁拟合宽度',
    'A steeper change in longitudinal magnetization means a narrower wall. Fit a line to the inverse hyperbolic tangent of the polarity-adjusted z component near the center. The reciprocal slope gives the width. Report its absolute relative error.',
    '纵向磁化变化越陡，畴壁越窄。对壁芯附近经极性校正的 z 分量取反双曲正切，再随位置做直线拟合。把斜率的倒数作为壁宽，将其与参考壁宽的绝对偏差除以参考壁宽。',
    'percent'
  ],
  mobility: [
    'Field-driven domain-wall mobility', '场驱动畴壁迁移率',
    'Track the wall center from 0.5 to 1 ns under +3 and −3 mT. Divide the polarity-corrected velocity difference by the 6 mT field separation, then take the absolute relative error against the reference mobility.',
    '在 +3 和 −3 mT 下，分别追踪畴壁中心从 0.5 到 1 ns 的位移。将两次平均速度之差按极性校正后除以 6 mT 的场强差，再取所得迁移率相对参考值的误差绝对值。',
    'percent'
  ]
};
