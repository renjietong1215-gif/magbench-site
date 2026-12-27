window.methodInfo = {
  'FLARE': {
    en: 'FLARE uses flow matching to sample local rotations from an initial magnetization field to a requested time. MagBench added physical conditioning and trained a new velocity network for each system. The scores describe those networks and depend on the sampling protocol.',
    zh: 'FLARE 用流匹配采样各处磁化相对于初态的旋转，直接生成指定时刻的磁化场。MagBench 增加了物理条件编码，并为每个体系从头训练速度网络。这里的成绩对应这些网络，也受抽样方案影响。',
    paper: 'https://arxiv.org/abs/2609.34070v2',
    code: '',
    preprint: true
  },
  'NeuralMAG': {
    en: 'NeuralMAG estimates the demagnetizing field with a real-space network. MagBench added geometry inputs, used group normalization and trained the network from scratch. The measurements include the numerical solver that advances the spins using this field.',
    zh: 'NeuralMAG 用实空间网络估计退磁场。MagBench 增加了几何输入，采用分组归一化，并从头训练网络。这里测量的是数值求解器利用该退磁场推进自旋后得到的结果。',
    paper: 'https://www.nature.com/articles/s42256-024-00914-7',
    code: '',
    preprint: false
  },
  'MagneX': {
    en: 'MagBench independently implemented the spectral operator that MagneX uses to approximate the demagnetizing field. It shares the local field calculation, solver and field supervision with the NeuralMAG adaptation. The scores apply only to this operator and its update schedule.',
    zh: 'MagBench 依据 MagneX 论文独立实现了用谱算子近似退磁场的分支。它与本项目的 NeuralMAG 适配版共用局域场计算、求解器和场监督。分数只反映这一分支在当前更新频率下的表现。',
    paper: 'https://doi.org/10.1109/TMAG.2026.3752386',
    code: '',
    preprint: false
  },
  'Schaffer–Exl AD': {
    en: 'This model separates antisymmetric and dissipative motion in a learned latent space. MagBench used the authors’ code to initialize the model, then added physical inputs, thermal noise and a decoder for magnetization changes. The checks measure the decoded spins, whose physical energy can differ from the learned latent potential.',
    zh: '这个模型把潜空间中的运动分为反对称项和耗散项。MagBench 用作者代码生成初始参数，加入物理条件和热噪声，并让解码器预测磁化变化。评测针对解码后的自旋，潜空间中学到的势函数不能直接等同于物理能量。',
    paper: 'https://doi.org/10.1088/2632-2153/aebff4',
    code: '',
    preprint: false
  },
  'CNO-FM': {
    en: 'This convolutional neural operator predicts the magnetization field directly at the requested time. MagBench fine-tuned a public micromagnetic checkpoint using 37 input channels for the state and physical conditions. The scores reflect the model after separate fine-tuning for each system.',
    zh: '这个卷积神经算子直接预测指定时刻的磁化场。MagBench 从公开的微磁检查点开始微调，用 37 个通道编码初态和物理条件。表中测量的是针对各体系分别微调后的模型。',
    paper: 'https://proceedings.neurips.cc/paper_files/paper/2024/hash/84e1b1ec17bb11c57234e96433022a9a-Abstract-Conference.html',
    code: '',
    preprint: false
  },
  'DPOT-Ti': {
    en: 'DPOT-Ti advances the field with an autoregressive transformer that reads a history of up to ten states. MagBench fine-tuned a public micromagnetic checkpoint and used steps of at most 250 ps. The fine-tuned models fill their history with their own predictions, so later endpoints can reflect errors from earlier steps.',
    zh: 'DPOT-Ti 用自回归 Transformer 逐步预测磁化场，最多读取十帧历史状态。MagBench 从公开的微磁权重开始微调，每步最多推进 250 ps。微调后的模型用自己的预测补充历史帧，因此较早的误差可能传到后续时刻。',
    paper: 'https://proceedings.mlr.press/v235/hao24d.html',
    code: '',
    preprint: false
  },
  'FNO': {
    en: 'A Fourier neural operator combines spatial information by mixing Fourier modes. MagBench trained its own implementation from scratch to predict the magnetization change from the initial field, physical conditions and thermal noise. Each query specifies an endpoint, leaving the intervening path unobserved.',
    zh: '傅里叶神经算子在频域混合不同模式，整合空间信息。MagBench 自行实现并从头训练这个模型，根据初始磁化场、物理条件和热扰动预测磁化增量。每次查询只给出一个时刻的结果，无法直接观察中间路径。',
    paper: 'https://openreview.net/forum?id=c8P9NQVtmnO',
    code: '',
    preprint: false
  },
  'U-Net': {
    en: 'U-Net combines coarse and fine spatial features through skip connections in a convolutional encoder and decoder. MagBench trained its own endpoint predictor using the same conditioning and loss as FNO. The comparison covers one trained model per system and cannot quantify variation across training runs.',
    zh: 'U-Net 通过编码器与解码器之间的跳跃连接，结合粗细不同的空间特征。MagBench 自行训练了终态预测器，沿用与 FNO 相同的条件编码和损失函数。每个体系只测了一份训练权重，无法估计多次训练之间的波动。',
    paper: 'https://doi.org/10.1007/978-3-319-24574-4_28',
    code: '',
    preprint: false
  }
};
