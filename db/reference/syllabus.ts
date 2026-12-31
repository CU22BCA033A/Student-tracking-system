// Chapters follow the current NCERT/PUC textbooks. College lecturers should review docs/SYLLABUS_REVIEW.md.
// "Unit | Chapter | topic; topic; …" with an optional leading flag:
//   ~ not in NEET/JEE Main   * entrance exams only (not in the current II PUC textbook)
const PHY1 = `
Measurement and motion | Units and Measurements | SI units; Significant figures; Dimensional analysis
Measurement and motion | Motion in a Straight Line | Velocity and acceleration; Equations of motion; Motion graphs
Measurement and motion | Motion in a Plane | Vectors; Projectile motion; Uniform circular motion
Forces and energy | Laws of Motion | Newton's laws; Friction; Circular motion dynamics
Forces and energy | Work, Energy and Power | Work-energy theorem; Conservation of energy; Collisions
Forces and energy | System of Particles and Rotational Motion | Centre of mass; Torque and angular momentum; Moment of inertia
Forces and energy | Gravitation | Law of gravitation; Gravitational potential energy; Satellites
Properties of matter | Mechanical Properties of Solids | Stress and strain; Elastic moduli; Stress-strain curve
Properties of matter | Mechanical Properties of Fluids | Pressure; Bernoulli's principle; Viscosity and surface tension
Heat | Thermal Properties of Matter | Thermal expansion; Calorimetry; Heat transfer
Heat | Thermodynamics | First law; Thermodynamic processes; Second law
Heat | Kinetic Theory | Ideal gas laws; Degrees of freedom; Mean free path
Oscillations and waves | Oscillations | Simple harmonic motion; Energy in SHM; Simple pendulum
Oscillations and waves | Waves | Wave equation; Standing waves; Beats`;
const PHY2 = `
Electrostatics | Electric Charges and Fields | Coulomb's law; Electric field; Gauss's law
Electrostatics | Electrostatic Potential and Capacitance | Potential; Capacitors; Energy stored
Current and magnetism | Current Electricity | Ohm's law; Kirchhoff's rules; Wheatstone bridge
Current and magnetism | Moving Charges and Magnetism | Lorentz force; Biot-Savart law; Ampere's law
Current and magnetism | Magnetism and Matter | Bar magnet; Magnetisation; Magnetic materials
Electromagnetism | Electromagnetic Induction | Faraday's law; Lenz's law; Inductance
Electromagnetism | Alternating Current | LCR circuits; Resonance; Transformers
Electromagnetism | Electromagnetic Waves | Displacement current; Electromagnetic spectrum
Optics | Ray Optics and Optical Instruments | Refraction; Lenses and mirrors; Optical instruments
Optics | Wave Optics | Huygens' principle; Interference; Diffraction
Modern physics | Dual Nature of Radiation and Matter | Photoelectric effect; de Broglie waves
Modern physics | Atoms | Bohr model; Hydrogen spectrum
Modern physics | Nuclei | Binding energy; Radioactivity; Fission and fusion
Modern physics | Semiconductor Electronics | Semiconductors; p-n junction; Rectifiers`;
const CHE1 = `
Physical chemistry | Some Basic Concepts of Chemistry | Mole concept; Stoichiometry; Concentration terms
Physical chemistry | Structure of Atom | Bohr model; Quantum numbers; Electronic configuration
Inorganic chemistry | Classification of Elements and Periodicity | Periodic table; Periodic trends
Inorganic chemistry | Chemical Bonding and Molecular Structure | VSEPR theory; Hybridisation; Molecular orbital theory
Physical chemistry | Thermodynamics | Enthalpy; Entropy; Gibbs energy
Physical chemistry | Equilibrium | Chemical equilibrium; Ionic equilibrium; Buffers and solubility product
Physical chemistry | Redox Reactions | Oxidation number; Balancing redox reactions
Organic chemistry | Organic Chemistry: Basic Principles and Techniques | Nomenclature; Isomerism; Reaction intermediates; Purification
Organic chemistry | Hydrocarbons | Alkanes; Alkenes and alkynes; Aromatic hydrocarbons`;
const CHE2 = `
Physical chemistry | Solutions | Concentration; Raoult's law; Colligative properties
Physical chemistry | Electrochemistry | Nernst equation; Conductance; Electrolysis and batteries
Physical chemistry | Chemical Kinetics | Rate law; Integrated rate equations; Arrhenius equation
* Inorganic chemistry | The p-Block Elements | Groups 13 and 14; Groups 15 and 16; Groups 17 and 18
Inorganic chemistry | The d- and f-Block Elements | Transition metal properties; Lanthanoids and actinoids
Inorganic chemistry | Coordination Compounds | Nomenclature; Isomerism; Crystal field theory
Organic chemistry | Haloalkanes and Haloarenes | Preparation; SN1 and SN2 reactions; Haloarenes
Organic chemistry | Alcohols, Phenols and Ethers | Alcohols; Phenols; Ethers
Organic chemistry | Aldehydes, Ketones and Carboxylic Acids | Nucleophilic addition; Named reactions; Carboxylic acids
Organic chemistry | Amines | Basicity; Preparation; Diazonium salts
Organic chemistry | Biomolecules | Carbohydrates; Proteins; Nucleic acids`;
const MAT1 = `
Sets and functions | Sets | Set operations; Venn diagrams
Sets and functions | Relations and Functions | Domain and range; Types of functions
Sets and functions | Trigonometric Functions | Identities; Compound angles; Trigonometric equations
Algebra | Complex Numbers and Quadratic Equations | Algebra of complex numbers; Modulus and argument; Quadratic roots
~ Algebra | Linear Inequalities | Inequalities in one variable
Algebra | Permutations and Combinations | Counting principle; Permutations; Combinations
Algebra | Binomial Theorem | Expansion; General term
Algebra | Sequences and Series | Arithmetic progression; Geometric progression; Means
Coordinate geometry | Straight Lines | Slope; Forms of a line; Distance of a point
Coordinate geometry | Conic Sections | Circle; Parabola; Ellipse and hyperbola
Coordinate geometry | Introduction to Three Dimensional Geometry | Coordinates in space; Distance formula
Calculus | Limits and Derivatives | Limits; First principles; Rules of differentiation
Statistics and probability | Statistics | Mean deviation; Variance and standard deviation
Statistics and probability | Probability | Events; Axioms of probability`;
const MAT2 = `
Relations and functions | Relations and Functions | Equivalence relations; One-one and onto functions
Relations and functions | Inverse Trigonometric Functions | Principal values; Properties
Algebra | Matrices | Matrix operations; Symmetric matrices; Inverse
Algebra | Determinants | Area of a triangle; Adjoint; Solving linear equations
Calculus | Continuity and Differentiability | Continuity; Chain rule; Logarithmic differentiation
Calculus | Application of Derivatives | Rate of change; Increasing and decreasing functions; Maxima and minima
Calculus | Integrals | Methods of integration; Partial fractions; Definite integrals
Calculus | Application of Integrals | Area under curves
Calculus | Differential Equations | Order and degree; Separable equations; Linear equations
Vectors and geometry | Vector Algebra | Dot product; Cross product
Vectors and geometry | Three Dimensional Geometry | Direction cosines; Lines in space; Shortest distance
~ Linear programming | Linear Programming | Graphical method
Probability | Probability | Conditional probability; Bayes' theorem; Independent events`;
const BIO1 = `
Diversity in the living world | The Living World | Taxonomic categories; Nomenclature
Diversity in the living world | Biological Classification | Monera and Protista; Fungi; Viruses
Diversity in the living world | Plant Kingdom | Algae and bryophytes; Pteridophytes; Gymnosperms and angiosperms
Diversity in the living world | Animal Kingdom | Basis of classification; Non-chordates; Chordates
Structural organisation | Morphology of Flowering Plants | Root, stem and leaf; Flower and fruit; Plant families
Structural organisation | Anatomy of Flowering Plants | Tissue systems; Dicot and monocot anatomy
Structural organisation | Structural Organisation in Animals | Animal tissues; Frog
Cell | Cell: The Unit of Life | Prokaryotic cells; Cell organelles; Nucleus
Cell | Biomolecules | Proteins; Nucleic acids; Enzymes
Cell | Cell Cycle and Cell Division | Mitosis; Meiosis
Plant physiology | Photosynthesis in Higher Plants | Light reaction; Calvin cycle; C4 pathway
Plant physiology | Respiration in Plants | Glycolysis; Krebs cycle; Electron transport
Plant physiology | Plant Growth and Development | Growth; Plant hormones
Human physiology | Breathing and Exchange of Gases | Mechanism of breathing; Transport of gases
Human physiology | Body Fluids and Circulation | Blood; Heart and cardiac cycle; ECG
Human physiology | Excretory Products and their Elimination | Nephron; Urine formation
Human physiology | Locomotion and Movement | Muscle contraction; Skeletal system
Human physiology | Neural Control and Coordination | Neuron; Nerve impulse; Human brain
Human physiology | Chemical Coordination and Integration | Endocrine glands; Hormone action`;
const BIO2 = `
Reproduction | Sexual Reproduction in Flowering Plants | Pollination; Double fertilisation; Seed and fruit
Reproduction | Human Reproduction | Gametogenesis; Menstrual cycle; Pregnancy
Reproduction | Reproductive Health | Birth control; Infertility
Genetics and evolution | Principles of Inheritance and Variation | Mendel's laws; Linkage; Genetic disorders
Genetics and evolution | Molecular Basis of Inheritance | DNA replication; Transcription and translation; Lac operon
Genetics and evolution | Evolution | Evidence of evolution; Hardy-Weinberg principle
Human welfare | Human Health and Disease | Common diseases; Immunity; Cancer and AIDS
Human welfare | Microbes in Human Welfare | Household and industry; Sewage treatment; Biocontrol
Biotechnology | Biotechnology: Principles and Processes | Restriction enzymes; Vectors; PCR
Biotechnology | Biotechnology and its Applications | Bt crops; Gene therapy; Transgenic animals
Ecology | Organisms and Populations | Population attributes; Growth models; Interactions
Ecology | Ecosystem | Productivity; Energy flow; Pyramids
Ecology | Biodiversity and Conservation | Patterns of diversity; Loss of diversity; Conservation`;
const CSC1 = `
Computer fundamentals | Computer System | Hardware and memory; Software
Computer fundamentals | Encoding Schemes and Number System | ASCII and Unicode; Number conversions
Computer fundamentals | Emerging Trends | Artificial intelligence; Cloud computing
Problem solving | Introduction to Problem Solving | Algorithms; Flowcharts
Python programming | Getting Started with Python | Variables and data types; Operators; Input and output
Python programming | Flow of Control | Selection; Loops
Python programming | Functions | User-defined functions; Scope of variables
Python programming | Strings | String operations; String methods
Python programming | Lists | List operations; List methods
Python programming | Tuples and Dictionaries | Tuples; Dictionaries
Society | Societal Impact | Digital footprint; Cyber crime and data protection`;
const CSC2 = `
Python programming | Exception Handling in Python | Built-in exceptions; try and except
Python programming | File Handling in Python | Text files; Pickle module
Data structures | Stack | Push and pop; Expression conversion
Data structures | Queue | Queue operations; Deque
Data structures | Sorting | Bubble sort; Selection and insertion sort
Data structures | Searching | Linear search; Binary search; Hashing
Data and databases | Understanding Data | Data processing; Statistical techniques
Data and databases | Database Concepts | Relational model; Keys
Data and databases | Structured Query Language (SQL) | Data definition; Queries; Joins
Networks and security | Computer Networks | Types of networks; Topologies; Network devices
Networks and security | Data Communication | Bandwidth; Transmission media; Protocols
Networks and security | Security Aspects | Malware; Firewall and encryption`;

export type SeedChapter = { id: string; subject: string; year: 1 | 2; unit: string; name: string; seq: number; exams: string[]; topics: string[] };
function parse(subject: string, year: 1 | 2, text: string): SeedChapter[] {
  return text.trim().split('\n').map((line, i) => {
    const flag = /^[~*]/.exec(line)?.[0];
    const [unit, name, topics] = line.replace(/^[~*]\s*/, '').split('|').map((s) => s.trim());
    const entrance = subject === 'CSC' ? [] : subject === 'BIO' ? ['NEET'] : subject === 'MAT' ? ['JEE_MAIN'] : ['NEET', 'JEE_MAIN'];
    const exams = [
      ...(flag === '~' ? [] : entrance),
      ...(subject === 'CSC' || flag === '*' ? [] : ['KCET']),
      ...(year === 2 && flag !== '*' ? ['BOARD'] : []),
    ];
    return { id: `${subject}-${year}-${String(i + 1).padStart(2, '0')}`, subject, year, unit, name, seq: year * 100 + i + 1, exams, topics: topics.split(';').map((t) => t.trim()) };
  });
}
export const CHAPTERS: SeedChapter[] = [
  ...parse('PHY', 1, PHY1), ...parse('PHY', 2, PHY2), ...parse('CHE', 1, CHE1), ...parse('CHE', 2, CHE2),
  ...parse('MAT', 1, MAT1), ...parse('MAT', 2, MAT2), ...parse('BIO', 1, BIO1), ...parse('BIO', 2, BIO2),
  ...parse('CSC', 1, CSC1), ...parse('CSC', 2, CSC2),
];
// chapter ← what it builds on
export const PREREQUISITES: [string, string][] = [
  ['PHY-1-03', 'PHY-1-02'], ['PHY-1-04', 'PHY-1-03'], ['PHY-1-05', 'PHY-1-04'], ['PHY-1-06', 'PHY-1-05'], ['PHY-1-14', 'PHY-1-13'],
  ['PHY-2-02', 'PHY-2-01'], ['PHY-2-03', 'PHY-2-02'], ['PHY-2-04', 'PHY-2-03'], ['PHY-2-06', 'PHY-2-04'], ['PHY-2-07', 'PHY-2-06'], ['PHY-2-10', 'PHY-1-14'], ['PHY-2-12', 'PHY-2-11'],
  ['CHE-1-04', 'CHE-1-02'], ['CHE-1-06', 'CHE-1-01'], ['CHE-1-09', 'CHE-1-08'], ['CHE-2-01', 'CHE-1-01'], ['CHE-2-02', 'CHE-1-07'], ['CHE-2-06', 'CHE-2-05'],
  ['CHE-2-07', 'CHE-1-08'], ['CHE-2-08', 'CHE-2-07'], ['CHE-2-09', 'CHE-2-08'], ['CHE-2-10', 'CHE-2-09'],
  ['MAT-2-02', 'MAT-1-03'], ['MAT-2-04', 'MAT-2-03'], ['MAT-2-05', 'MAT-1-12'], ['MAT-2-06', 'MAT-2-05'], ['MAT-2-07', 'MAT-2-05'], ['MAT-2-08', 'MAT-2-07'], ['MAT-2-09', 'MAT-2-07'], ['MAT-2-11', 'MAT-2-10'], ['MAT-2-13', 'MAT-1-14'],
  ['BIO-1-10', 'BIO-1-08'], ['BIO-2-04', 'BIO-1-10'], ['BIO-2-05', 'BIO-1-09'], ['BIO-2-09', 'BIO-2-05'], ['BIO-2-10', 'BIO-2-09'],
  ['CSC-1-06', 'CSC-1-05'], ['CSC-1-07', 'CSC-1-06'], ['CSC-2-03', 'CSC-1-09'], ['CSC-2-09', 'CSC-2-08'],
];
