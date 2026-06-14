require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

const initialNotes = [
  {
    title: "コードの品質について",
    content:
      "「どんなバカでも、コンピューターが理解できるコードは書ける。優れたプログラマーは、人間が理解できるコードを書く。」",
  },
  {
    title: "完璧を求めることについて",
    content:
      "「完璧を達成するのは、付け加えるものが何もなくなった時ではなく、取り除くものが何もなくなった時である。」",
  },
  {
    title: "デバッグの本質",
    content:
      "「デバッグは、最初にコードを書く時の2倍は難しい。だから、コードを書く時に賢さを限界まで使ったなら、デバッグする時には力不足だ。」",
  },
  {
    title: "エラーハンドリングの重要性",
    content:
      "「エラーは何も言わずに過ぎ去ってはいけない。明示的に黙らされていない限りは。」",
  },
  {
    title: "単純さの価値",
    content: "「単純さは究極の洗練である。」 ",
  },
  {
    title: "プログラマーの心得",
    content:
      "「優れたプログラマーになるための最も重要な特質は、自分のミスを認める能力である。」 - ブルックス",
  },
  {
    title: "コードレビューについて",
    content:
      "「コードレビューは、バグを見つけるためだけでなく、知識を共有し、より良いコードを書く方法を学ぶためにある。」",
  },
  {
    title: "継続的改善",
    content:
      "「ソフトウェアは庭のようなものだ。継続的に手入れをしなければ、雑草が生い茂ってしまう。」",
  },
  {
    title: "チームワークの重要性",
    content:
      "「一人では何もできない。しかし、みんなで力を合わせれば、驚くべきことができる。」",
  },
  {
    title: "学び続けることの大切さ",
    content:
      "「プログラミングの世界では、学習を止めた瞬間から、あなたは時代遅れになり始める。技術は常に進化している。」",
  },
];

async function insertInitialData() {
  await pool.query(`
    CREATE TABLE notes (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  console.log("初期データを挿入しています...");

  for (const note of initialNotes) {
    await pool.query("INSERT INTO notes (title, content) VALUES ($1, $2)", [
      note.title,
      note.content,
    ]);
  }

  console.log(`初期データ ${initialNotes.length} 件を挿入しました`);
}

async function initializeDb() {
  try {
    console.log("データベースに接続しています...");
    await pool.query("SELECT 1");
    console.log("データベース接続が確立されました");

    const tableExists = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'notes'
    `);

    if (tableExists.rows.length === 0) {
      console.log("データベースを初期化しています...");
      await insertInitialData();
      console.log("データベースが初期化されました");
    } else {
      console.log("既存のデータベースを使用します");
    }
  } catch (error) {
    console.error("データベースの初期化に失敗しました:", error);
    throw error;
  }
}

app.get("/notes", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 9;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let notesQuery = 'SELECT * FROM notes';
    let countQuery = 'SELECT COUNT(*) AS total FROM notes';
    let queryParams = [];

    if (search) {
      notesQuery += " WHERE title ILIKE $1 OR content ILIKE $2";
      countQuery += " WHERE title ILIKE $1 OR content ILIKE $2";
      queryParams = [`%${search}%`, `%${search}%`];
    }

    const limitIdx = queryParams.length + 1;
    const offsetIdx = queryParams.length + 2;
    notesQuery += ` ORDER BY "updatedAt" DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`;
    queryParams.push(limit, offset);

    const notesResult = await pool.query(notesQuery, queryParams);
    const countResult = await pool.query(
      countQuery,
      search ? [`%${search}%`, `%${search}%`] : []
    );

    const totalItems = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalItems / limit);

    res.json({
      notes: notesResult.rows,
      pagination: {
        currentPage: page,
        totalPages: totalPages,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.get("/notes/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("SELECT * FROM notes WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Note not found" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.post("/notes", async (req, res) => {
  try {
    console.log("POST /notes - リクエストボディ:", req.body);
    const { title, content } = req.body;

    if (!title || !content) {
      console.log("タイトルまたは内容が不足しています");
      return res.status(400).json({ error: "Title and content are required" });
    }

    console.log("ノートを作成しています:", { title, content });
    const result = await pool.query(
      "INSERT INTO notes (title, content) VALUES ($1, $2) RETURNING *",
      [title, content]
    );
    console.log("作成されたノート:", result.rows[0]);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("ノート作成エラー:", error);
    res.status(500).json({ error: "Internal Server Error", details: error.message });
  }
});

app.put("/notes/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;

    const existingResult = await pool.query(
      "SELECT * FROM notes WHERE id = $1",
      [id]
    );
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ error: "Note not found" });
    }

    const existingNote = existingResult.rows[0];
    const updatedTitle = title ? title : existingNote.title;
    const updatedContent = content ? content : existingNote.content;

    const result = await pool.query(
      'UPDATE notes SET title = $1, content = $2, "updatedAt" = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
      [updatedTitle, updatedContent, id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.delete("/notes/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("DELETE FROM notes WHERE id = $1", [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Note not found" });
    }

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

initializeDb()
  .then(() => {
    const PORT = process.env.PORT || 3001;
    app.listen(PORT, () => {
      console.log(`サーバーが http://localhost:${PORT} で起動しています`);
    });
  })
  .catch((error) => {
    console.error("データベースの初期化に失敗しました:", error);
    process.exit(1);
  });
