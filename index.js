import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Server } from 'socket.io';
import cookieParser from 'cookie-parser';
import { connectToDatabase, pool } from './db/index.js';
import session from 'express-session';
import { checkLoggedIn, byPassLogin } from './middlewares.js';
import bcrypt from 'bcrypt';

const port = process.env.PORT || 5000;

const app = express();

const __dirname = dirname(fileURLToPath(import.meta.url));

app.use(cookieParser());
app.set('view engine', 'ejs');
app.set('views', __dirname); // point views to project root (login.ejs lives here)
app.use(express.urlencoded({ extended: false }));

app.use(session({
  secret: 'hard_secret_key',
  resave: true,
  saveUninitialized: false,
  cookie: {
    maxAge: 60000 * 60 //1hr session time
  }
}))

const server = createServer(app);
const io = new Server(server, {
  connectionStateRecovery: {}
});

async function hashpwd(password) {
  const salt = await bcrypt.genSalt();
  const hashedpwd = await bcrypt.hash(password, salt);
  return hashedpwd;
}

async function comparepwd(userpwd, hashedpwd){
  const result = await bcrypt.compare(userpwd, hashedpwd);
  return result;
}

app.get('/', checkLoggedIn, (req, res) => {
  res.sendFile(join(__dirname, 'index.html'))
});

app.get('/register', byPassLogin, (req, res) => {
  res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
  const { username, email, password } = req.body;
  try {
    if (!username || !email || !password) {
      return res.render('register', { error: 'All fields are required' });
    }
    const hpwd = await hashpwd(password);
    await pool.query(
      'INSERT INTO user_det (username, email, pwd_hash, created_at) VALUES (?, ?, ?, NOW())',
      [username, email, hpwd]
    );
    return res.redirect('/login');
  } catch (err) {
    console.error('Register error:', err);
    return res.render('register', { error: 'Unable to register. Try again.' });
  }
});

app.get('/login', byPassLogin, (req, res) => {
  res.render('login', { error: null })
});

app.post('/login', async (req, res) => {

  const {username, password} = req.body;

  try {
    const [rows] = await pool.query('SELECT id, username, pwd_hash FROM user_det WHERE username=? LIMIT 1', [username]);

    if (!rows.length){
      return res.render('login', {error: 'Wrong Credentials'});
    }

    const user = rows[0];

    const cpwd = await comparepwd(password, user.pwd_hash);

    if(!cpwd){
      return res.render('login', {error: 'Wrong Credentials'});
    }

    req.session.user = { id: user.id, username: user.username, name: user.username };

    return res.redirect('/');
  } catch (err) {
    console.error('Login error:', err);
    return res.render('login', {error: 'Login Error'});
  }
});

app.get('/conversation/start', async(req, res) => {
  const [rows] = await pool.query('SELECT conversations_id from conversation_participants INNER_JOIN user_det ON conversation_participants.user_id = user_det.id WHERE user_det.username = ?', [req.body.username])

  if(rows){
    res.render('chatTab');
  } else{
      
  }
})

app.get('/logout', (req, res) => {
  req.session.destroy()
  res.clearCookie('connect.sid')
  res.redirect('/')
});

io.on('connection', async (socket) => {
  socket.on('chat message', async (msg, clientOffset, callback) => {
    try {
      const [result] = await pool.query('INSERT INTO sqldb (content, client_offset) VALUES (?, ?)', [msg, clientOffset]);
      io.emit('chat message', msg, result.insertId);
      callback();
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') {
        callback();
      } else {
        console.error("Error while inserting message", e);
        callback();
      }
    }
  });

  if (!socket.recovered) {
    try {
      const serverOffset = socket.handshake.auth.serverOffset || 0;
      const QUERY = "SELECT id, content FROM sqldb WHERE id > ?";
      const [rows] = await pool.query(QUERY, [serverOffset]);
  
      for (const row of rows) {
        socket.emit('chat message', row.content, row.id);
      }
    } catch (e) {
      console.error("Error while recovering messages", e);
    }
  }
});

connectToDatabase().then(() => {
  server.listen(port, () => {
    console.log(`server running at http://localhost:${port}`);
  });
}).catch(error => {
  console.log("Error occured: ");
  console.log(error);
  process.exit(0);
});