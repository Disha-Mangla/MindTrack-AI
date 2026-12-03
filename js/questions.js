import { javascriptQuestions } from "./topics/javascript.js";
import { dbmsQuestions } from "./topics/dbms.js";
import { networksQuestions } from "./topics/networks.js";
import { pythonQuestions } from "./topics/python.js";
import { dsaQuestions } from "./topics/dsa.js";
import { osQuestions } from "./topics/os.js";

export const topicDetails = [
  {
    name: "JavaScript",
    shortLabel: "JavaScript",
    icon: "&lt;/&gt;",
    badgeClass: "topic-badge-js",
    color: "#8052E8",
    description: "Types, closures, prototypes, promises, async/await, and the browser event loop.",
  },
  {
    name: "DBMS",
    shortLabel: "DBMS",
    icon: "⛁",
    badgeClass: "topic-badge-dbms",
    color: "#70A5FF",
    description: "Relational keys, SQL queries, joins, normalization, indexing, and ACID transactions.",
  },
  {
    name: "Computer Networks",
    shortLabel: "Networks",
    icon: "☍",
    badgeClass: "topic-badge-net",
    color: "#75D6A1",
    description: "OSI & TCP/IP layers, IPv4 subnetting, DNS, HTTP, routing, and network security.",
  },
  {
    name: "Python Programming",
    shortLabel: "Python",
    icon: "🐍",
    badgeClass: "topic-badge-py",
    color: "#F5B841",
    description: "Data structures, mutability, OOP, generators, exceptions, and Pythonic scoping.",
  },
  {
    name: "Data Structures & Algorithms",
    shortLabel: "DSA",
    icon: "◈",
    badgeClass: "topic-badge-dsa",
    color: "#FF85A1",
    description: "Arrays, linked lists, stacks, queues, trees, graphs, sorting, and Big-O analysis.",
  },
  {
    name: "Operating Systems",
    shortLabel: "OS",
    icon: "⚙",
    badgeClass: "topic-badge-os",
    color: "#57C7D4",
    description: "Processes, threads, CPU scheduling, virtual memory, deadlocks, and synchronization.",
  },
];

export const questionBank = [
  ...javascriptQuestions,
  ...dbmsQuestions,
  ...networksQuestions,
  ...pythonQuestions,
  ...dsaQuestions,
  ...osQuestions,
];

export const topics = topicDetails.map((item) => item.name);
export const difficulties = ["Easy", "Medium", "Hard"];
export const questionCounts = Object.fromEntries(topics.map((topic) => [
  topic,
  questionBank.filter((item) => item.topic === topic).length,
]));

export const topicDifficultyCounts = Object.fromEntries(topics.map((topic) => {
  const inTopic = questionBank.filter((item) => item.topic === topic);
  return [
    topic,
    {
      total: inTopic.length,
      Easy: inTopic.filter((item) => item.difficulty === "Easy").length,
      Medium: inTopic.filter((item) => item.difficulty === "Medium").length,
      Hard: inTopic.filter((item) => item.difficulty === "Hard").length,
    },
  ];
}));
