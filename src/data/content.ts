// Every fact on the site and on /cv lives here. Edit this file to update both.

export const asset = (path: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${path}`;

export const me = {
  name: 'Ahmed Badr',
  fullName: 'Ahmed Islam Farouk Abbas Badr',
  place: 'Alexandria, Egypt',
  email: 'ahmedislamfaroukabbas@gmail.com',
  github: 'https://github.com/ahmedislamfarouk',
  linkedin: 'https://www.linkedin.com/in/ahmed-islam-a92b20262',
};

export interface Role {
  dates: string;
  title: string;
  place: string;
  detail: string;
}

export const education: Role[] = [
  {
    dates: '2026 to now',
    title: 'M.Sc. in Computer Science (AI)',
    place: 'Alamein International University',
    detail: 'Research on computer vision.',
  },
  {
    dates: '2022 to 2026',
    title: 'B.Sc. in Computer Science and Engineering, AI major',
    place: 'Alamein International University',
    detail: 'GPA 3.80 out of 4.0.',
  },
];

export const roles: Role[] = [
  {
    dates: '2026',
    title: 'Intern',
    place: 'SOUP Growth',
    detail:
      'Built automation for a marketing agency: an archive that checks public competitor ads, forms and landing pages every day, keeps every version, reads them with AI and reports to Slack. Also helped build a service that compares booking records across systems and reports mismatches.',
  },
  {
    dates: 'Mar to Jun 2026',
    title: 'Student teaching assistant',
    place: 'Alamein International University',
    detail:
      'Helped design assignments and ran lab support for Natural Language Processing (Dr. Ashraf Elsayed) and Image Processing (Dr. Essam Abdelatif).',
  },
  {
    dates: 'Jan 2025 to Apr 2026',
    title: 'Undergraduate research assistant',
    place: 'Alamein International University',
    detail:
      'Speech emotion recognition with Dr. Mohamed Abdelrahman and Eng. Mohamed Elredeny.',
  },
  {
    dates: 'Jun to Jul 2025',
    title: 'Research intern',
    place: 'James Madison University, Virginia, USA',
    detail:
      'Perception for an autonomous golf cart and a sobriety detection system, with Dr. Samy El-Tawab and Dr. Ahmad Salman.',
  },
  {
    dates: 'Jan to Jun 2025',
    title: 'Software engineering intern',
    place: 'Virginia Tech, remote',
    detail: 'Search over project documents using language models and vector databases, with Dr. Mohamed Seyam.',
  },
  {
    dates: 'Jul to Sep 2024',
    title: 'Research intern',
    place: 'University of Louisville, Kentucky, USA',
    detail:
      'Non-invasive detection of kidney transplant rejection with Dr. Ayman El-Baz. Third place, Engineering Co-op Student Award, Research!Louisville 2024.',
  },
];

export interface Stop {
  /** Which caption of the film it is. */
  cap: 'bsc' | 'kidney' | 'poster' | 'search' | 'repo' | 'cart' | 'gaze' | 'speech' | 'soup' | 'now';
  title: string;
  roles?: { title: string; line: string; dates?: string }[];
  line?: string;
  link?: { text: string; href: string };
}

/** The same history as stops on the globe, oldest first, each beside what was made there. */
export const journey: Stop[] = [
  {
    cap: 'bsc',
    title: 'Alamein, Egypt',
    roles: [{ title: 'B.Sc. Computer Science, AI', line: 'GPA 3.80 out of 4.0', dates: '2022 to 2026' }],
    line: 'Built along the way: a cloud learning platform on AWS.',
  },
  {
    cap: 'kidney',
    title: 'Louisville, Kentucky',
    roles: [{ title: 'Research intern, University of Louisville', line: 'Kidney transplant rejection, found without a biopsy', dates: 'Jul to Sep 2024' }],
  },
  {
    cap: 'poster',
    title: 'Third place',
    line: 'Engineering Co-op Student Award, Research!Louisville 2024. Scans, genes and lab results, read together.',
    link: { text: 'Open the poster', href: '/media/poster-kidney.webp' },
  },
  {
    cap: 'search',
    title: 'Virginia Tech, from home',
    roles: [{ title: 'Software engineering intern', line: 'Finds past projects by meaning, even inside diagrams', dates: 'Jan to Jun 2025' }],
  },
  {
    cap: 'repo',
    title: 'One library for every project',
    line: 'Built by students in Egypt and Virginia, so good work gets found and used again.',
    link: { text: 'Open the poster', href: '/media/poster-vt.webp' },
  },
  {
    cap: 'cart',
    title: 'Harrisonburg, Virginia',
    roles: [{ title: 'Research intern, James Madison University', line: 'Eyes for a self-driving golf cart', dates: 'Jun to Jul 2025' }],
  },
  { cap: 'gaze', title: 'Sobriety, read from the face', line: 'The second project there: gaze and more than 288 facial features.' },
  {
    cap: 'speech',
    title: 'Back in Alamein',
    roles: [
      { title: 'Research assistant', line: 'Recognising emotion in speech', dates: 'Jan 2025 to Apr 2026' },
      { title: 'Teaching assistant', line: 'Language and image processing', dates: 'Mar to Jun 2026' },
      { title: 'SkyVision', line: 'Built together with James Madison University' },
    ],
  },
  {
    cap: 'soup',
    title: 'Every ad, checked every day',
    roles: [{ title: 'Automation intern, SOUP Growth', line: 'Watches competitor ads, keeps every version and reports what changed', dates: '2026' }],
    line: 'Also there: booking records compared across systems to catch mistakes.',
  },
  {
    cap: 'now',
    title: 'Now',
    roles: [{ title: 'M.Sc. Computer Science, AI', line: 'Computer vision research', dates: '2026 to now' }],
  },
];

export interface Build {
  title: string;
  where: string;
  text: string;
  tools: string;
}

export const cart: Build = {
  title: 'A golf cart that sees people in 3D',
  where: 'James Madison University, summer 2025',
  text: 'A stereo camera finds people, measures how far away they are and tracks each one in 3D, so the cart can plan around them.',
  tools: 'ROS 2, ZED 2i stereo camera, YOLOv8, SSD, Docker',
};

/** Who the graduation project was built with. */
export const partners = {
  title: 'Built with James Madison University',
  text: 'A joint graduation project with Alamein International University.',
  people: 'Supervised by Dr. Ahmed Shalaby, Dr. Samy El-Tawab and Dr. Ahmad Salman',
};

export const skyvision: Build = {
  title: 'SkyVision, a drone swarm that shares its work',
  where: 'Graduation project with James Madison University',
  text: 'Five simulated drones split up a neighbourhood, look for fires and map it together. They learn to coordinate with multi-agent reinforcement learning, and train as a group with federated learning.',
  tools: 'Multi-agent RL, federated learning, vision-language models, Isaac Sim, Gazebo',
};

export const moreBuilds: Build[] = [
  {
    title: 'Competitor ad archive',
    where: 'SOUP Growth, 2026',
    text: 'Checks public ads, forms and landing pages every day, keeps every version, reads the pictures with AI and reports to Slack.',
    tools: 'Python, FastAPI, PostgreSQL with pgvector, Playwright, React, Docker',
  },
  {
    title: 'Kidney transplant rejection grading',
    where: 'University of Louisville, 2024',
    text: 'Combines imaging, genomic and clinical data to grade rejection without a biopsy. Third place at Research!Louisville.',
    tools: 'TensorFlow, scikit-learn, XGBoost, CatBoost',
  },
  {
    title: 'Sobriety detection from the face',
    where: 'James Madison University, 2025',
    text: 'Profiles each person with a Siamese network, then looks for signs of intoxication in their gaze and in more than 288 facial features.',
    tools: 'OpenFace, OpenCV, Siamese networks',
  },
  {
    title: 'Search for project archives',
    where: 'Virginia Tech, 2025',
    text: 'Finds past projects by meaning, including text inside diagrams, and answers questions with the sources it found.',
    tools: 'Flask, FAISS, Qdrant, Sentence-BERT, PaddleOCR, Supabase, React, Next.js',
  },
  {
    title: 'Cloud AI learning platform',
    where: 'Alamein International University',
    text: 'An event-driven platform on AWS where each service keeps its own storage and releases are automated.',
    tools: 'AWS, Kafka, Docker, CI/CD',
  },
];

/** What the Code chapter lists. `uses` lights those towers, spelled as in src/film/signs.ts. */
export const stack: { title: string; tools: string; uses: string[] }[] = [
  { title: 'Models', tools: 'PyTorch, TensorFlow, scikit-learn, OpenCV', uses: ['PYTHON', 'PYTORCH', 'OPENCV'] },
  { title: 'Robots and sensors', tools: 'ROS 2, ZED cameras, Isaac Sim, Arduino', uses: ['PYTHON', 'C++', 'ROS2'] },
  { title: 'Back ends', tools: 'FastAPI, Flask, PostgreSQL, vector search', uses: ['PYTHON', 'SQL', 'FASTAPI'] },
  { title: 'Web apps', tools: 'React, Next.js, Three.js', uses: ['TS', 'JS', 'REACT', 'NEXT'] },
  { title: 'Running it', tools: 'Docker, Linux, AWS, Kafka, CI/CD', uses: ['DOCKER', 'LINUX', 'AWS', 'KAFKA'] },
];

export const medals = { gold: 17, silver: 10, bronze: 16 };

export const skills = [
  ['Languages', 'Python, C++, Java, JavaScript, TypeScript, R, SQL'],
  ['Machine learning', 'PyTorch, TensorFlow and Keras, scikit-learn, pandas, NumPy'],
  ['Vision and robotics', 'OpenCV, YOLO, Faster R-CNN, ROS 2, ZED, Isaac Sim, Gazebo'],
  ['Engineering', 'Docker, FastAPI, Flask, Git, Linux, PostgreSQL, AWS'],
  ['Spoken', 'Arabic (native), English (fluent, IELTS 7.5)'],
] as const;
