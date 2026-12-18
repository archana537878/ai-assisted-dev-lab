const csvPath = "Class survey.csv";
const excludedColumns = new Set(["Timestamp", "Section"]);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (insideQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      insideQuotes = true;
    } else if (character === ",") {
      row.push(field.trim());
      field = "";
    } else if (character === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (character !== "\r") {
      field += character;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

function parseNumericAnswer(value, question) {
  const normalizedValue = value.replace(/,/g, "");
  const match = normalizedValue.match(
    /^([-+]?(?:\d+(?:\.\d+)?|\.\d+))\s*(\+)?\s*(minutes?|mins?|hours?|hrs?)?/i,
  );
  if (!match) {
    return null;
  }

  const unit = match[3] || "";
  const remainder = normalizedValue.slice(match[0].length).trim();
  if (remainder && (!unit || !/^(in|while|for)\b/i.test(remainder))) {
    return null;
  }

  let number = Number(match[1]);
  if (/^(hours?|hrs?)$/i.test(unit) && /\bminutes?\b/i.test(question)) {
    number *= 60;
  }

  return {
    number,
    approximate: Boolean(match[2]) || Boolean(remainder),
  };
}

function sectionSortKey(section) {
  if (/^\d+$/.test(section)) {
    return [0, Number(section)];
  }
  return [1, section.toLowerCase()];
}

function makeElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function makeQuestionCard(question, answers) {
  const card = makeElement("article", "question-card");
  card.append(makeElement("h3", "", question));

  const parsedNumbers = answers.map((answer) =>
    parseNumericAnswer(answer, question),
  );
  const isNumeric =
    answers.length > 0 && parsedNumbers.every((answer) => answer !== null);

  if (answers.length === 0) {
    card.append(makeElement("p", "answer-label", "No answers"));
    card.append(makeElement("p", "answer", "—"));
    return card;
  }

  if (isNumeric) {
    const average =
      parsedNumbers.reduce((sum, answer) => sum + answer.number, 0) /
      parsedNumbers.length;
    const isApproximate = parsedNumbers.some((answer) => answer.approximate);
    card.append(makeElement("p", "answer-label", "Average"));
    card.append(
      makeElement(
        "p",
        "answer",
        `${isApproximate ? "About " : ""}${average.toLocaleString(undefined, {
          maximumFractionDigits: 1,
        })}`,
      ),
    );
    card.append(
      makeElement("p", "answer-detail", `From ${answers.length} numeric answers`),
    );
    return card;
  }

  const counts = new Map();
  const displayAnswers = new Map();
  for (const answer of answers) {
    const key = answer.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
    if (!displayAnswers.has(key)) {
      displayAnswers.set(key, answer);
    }
  }

  const highestCount = Math.max(...counts.values());
  const topAnswers = [...counts.entries()]
    .filter(([, count]) => count === highestCount)
    .map(([key]) => displayAnswers.get(key))
    .sort((left, right) => left.localeCompare(right));

  card.append(
    makeElement(
      "p",
      "answer-label",
      topAnswers.length > 1 ? "Most common · tie" : "Most common response",
    ),
  );
  card.append(makeElement("p", "answer", topAnswers.join(" / ")));
  card.append(
    makeElement(
      "p",
      "answer-detail",
      `${highestCount} of ${answers.length} answers`,
    ),
  );
  return card;
}

function renderResults(csvText) {
  const rows = parseCsv(csvText.replace(/^\uFEFF/, ""));
  if (rows.length < 2) {
    throw new Error("The survey CSV has no response rows.");
  }

  const headers = rows[0];
  const sectionIndex = headers.indexOf("Section");
  const missingHeaders = ["Section"].filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new Error(`Missing required CSV column: ${missingHeaders.join(", ")}`);
  }

  const questionColumns = headers
    .map((header, index) => ({ header, index }))
    .filter(({ header }) => !excludedColumns.has(header));
  const sections = new Map();

  for (const values of rows.slice(1)) {
    if (values.every((value) => value === "")) {
      continue;
    }

    const section = values[sectionIndex] || "(no section)";
    if (!sections.has(section)) {
      sections.set(section, []);
    }
    sections.get(section).push(values);
  }

  const results = document.querySelector("#results");
  const status = document.querySelector("#status");
  const orderedSections = [...sections.keys()].sort((left, right) => {
    const leftKey = sectionSortKey(left);
    const rightKey = sectionSortKey(right);
    return leftKey[0] - rightKey[0] || (leftKey[1] > rightKey[1] ? 1 : -1);
  });

  for (const sectionName of orderedSections) {
    const sectionRows = sections.get(sectionName);
    const section = makeElement("section", "section");
    const heading = makeElement("div", "section-heading");
    heading.append(makeElement("h2", "", `Section ${sectionName}`));
    heading.append(
      makeElement(
        "p",
        "",
        `${sectionRows.length} ${sectionRows.length === 1 ? "response" : "responses"}`,
      ),
    );
    section.append(heading);

    const questionGrid = makeElement("div", "question-grid");
    for (const { header, index } of questionColumns) {
      const answers = sectionRows
        .map((values) => values[index] || "")
        .filter((answer) => answer !== "");
      questionGrid.append(makeQuestionCard(header, answers));
    }
    section.append(questionGrid);
    results.append(section);
  }

  status.textContent = `${orderedSections.length} sections · ${questionColumns.length} questions`;
}

async function loadResults() {
  const status = document.querySelector("#status");
  try {
    const response = await fetch(csvPath);
    if (!response.ok) {
      throw new Error(`Could not load the survey CSV (${response.status}).`);
    }
    renderResults(await response.text());
  } catch (error) {
    status.textContent = `Could not load survey results: ${error.message}`;
    status.classList.add("error");
    console.error(error);
  }
}

loadResults();
