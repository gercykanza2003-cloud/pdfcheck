import { MAX_FILE_SIZE } from '@/lib/analysis/constants';
import { CRITICAL_SCORE_CAP, SEVERITY_PENALTY } from '@/lib/analysis/report/scoring';
import { formatBytes } from '@/lib/utils/format';

/** Réponses construites à partir des constantes du moteur, pour rester exactes. */
export const FAQ: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Mes fichiers sont-ils envoyés sur un serveur ?',
    answer:
      'Non. Le fichier est lu et analysé par votre navigateur, sur votre appareil. PDFCheck est un site statique : il n’existe aucun serveur applicatif capable de recevoir vos documents, et la politique de sécurité du site interdit au navigateur toute connexion vers un service tiers.',
  },
  {
    question: 'Quels fichiers puis-je analyser ?',
    answer: `Tout fichier PDF jusqu’à ${formatBytes(MAX_FILE_SIZE)}. Le type réel du fichier est vérifié d’après son contenu : une image ou un document Word renommé en « .pdf » est refusé, avec l’indication de son véritable format. Les documents protégés par un mot de passe sont acceptés : le mot de passe vous est demandé et n’est utilisé que localement.`,
  },
  {
    question: 'Que contient le rapport ?',
    answer:
      'Le nom, la taille et le nombre de pages du document, un score de diagnostic sur 100 et les résultats classés en trois catégories : problèmes détectés, avertissements et informations (contrôles réussis ou non vérifiés). Chaque résultat indique le contrôle, son statut, une explication, les pages concernées et une recommandation. Une section dédiée liste les limites du diagnostic, et le rapport se télécharge au format PDF.',
  },
  {
    question: 'Que signifie « non vérifié » ?',
    answer:
      'Un point non vérifié est un point que PDFCheck n’a pas pu établir : document protégé dont le mot de passe n’a pas été fourni, page illisible, erreur de lecture de PDF.js ou limite d’analyse. Aucune conclusion n’est alors affirmée, et la raison est toujours indiquée.',
  },
  {
    question: 'Un PDF numérisé est-il considéré comme défectueux ?',
    answer:
      'Non. Un PDF numérisé est un PDF valide dont les pages sont des images : il n’est jamais confondu avec un fichier illisible. PDFCheck signale simplement que son texte n’est pas extractible (ni recherche, ni lecture par un lecteur d’écran sans reconnaissance de caractères). Une page sans texte isolée, comme une couverture ou une illustration, n’est pas une anomalie.',
  },
  {
    question: 'Comment le score est-il calculé ?',
    answer: `Le score part de 100 et ne porte que sur les contrôles réellement exécutés. Chaque contrôle a un poids qui reflète son importance : un avertissement retire ${SEVERITY_PENALTY.warning} points par unité de poids, un problème détecté ${SEVERITY_PENALTY.critical} ; les contrôles réussis, les informations et les contrôles non vérifiés ne retirent rien. Un seul problème détecté limite le score à ${CRITICAL_SCORE_CAP}/100. La grille de calcul complète figure dans chaque rapport. Ce score est un indicateur interne : ni un score officiel de conformité, ni une mesure de l’accessibilité. Si le contenu n’a pas pu être lu (mot de passe non fourni, fichier illisible), aucun score n’est calculé.`,
  },
  {
    question: 'PDFCheck certifie-t-il l’accessibilité ou la conformité de mon document ?',
    answer:
      'Non. PDFCheck relève des indices techniques (balisage, langue, texte extractible, textes alternatifs…) en s’appuyant sur PDF.js, le moteur PDF open source de Mozilla. Il ne certifie la conformité ni aux WCAG, ni au RGAA, ni aux normes PDF/UA ou PDF/A, qui exigent une vérification humaine.',
  },
  {
    question: 'PDFCheck modifie-t-il mon document ou exécute-t-il son JavaScript ?',
    answer:
      'Ni l’un ni l’autre. PDFCheck est un outil de diagnostic en lecture seule : votre fichier n’est jamais modifié, et le JavaScript, les actions automatiques ou les pièces jointes qu’il contient sont détectés sans être exécutés ni ouverts.',
  },
  {
    question: 'Le rapport est-il conservé ?',
    answer:
      'Non. Le rapport n’existe que dans l’onglet de votre navigateur et disparaît à sa fermeture. Téléchargez-le au format PDF pour le conserver ou le partager : il est généré sur votre appareil et ne reprend aucun extrait du contenu de votre document.',
  },
  {
    question: 'Quels navigateurs sont compatibles ?',
    answer:
      'Les versions récentes de Chrome, Edge, Firefox et Safari, sur ordinateur, tablette et mobile.',
  },
];
