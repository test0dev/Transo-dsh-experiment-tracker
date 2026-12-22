// Unmodified public micrographs and published figures. See licenses/image-sources.md.
import nuclei from './images/nuclei.png'
import contours from './images/contours.png'
import candidates from './images/candidates.png'
import segments from './images/segments.png'
import ihc from './images/ihc.png'
import separation from './images/separation.png'
import lily from './images/lily.png'
import phase from './images/phase.png'

const source='David Root / scikit-image'
export const images = {
  nuclei:{src:nuclei,name:'核 DNA 荧光视野 · '+source},
  contours:{src:contours,name:'同一视野的等高线图 · '+source},
  candidates:{src:candidates,name:'原图、候选区域与全核掩膜 · '+source},
  segments:{src:segments,name:'重叠核与分割标签对照 · '+source},
  ihc:{src:ihc,name:'结肠腺体 FHL2 免疫组化 · CMMI / scikit-image'},
  separation:{src:separation,name:'染色分离后的伪彩显示 · CMMI / scikit-image'},
  lily:{src:lily,name:'铃兰茎横切面共聚焦图 · Genevieve Buckley / scikit-image'},
  phase:{src:phase,name:'悬浮细胞定量相位图 · Müller 等 / scikit-image'},
}
