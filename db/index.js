import { createPool } from "mysql2/promise"; 

import { config } from "dotenv";

config();  //loads the environment variables from the .env file

const pool = createPool({
    port: process.env.MYSQL_PORT,
    password: process.env.MYSQL_PASSWORD,
    host: process.env.MYSQL_HOST,
    database: process.env.MYSQL_DATABASE_NAME,
    user: process.env.MYSQL_USER,
    connectionLimit: 10 //for defining the group of connections which can access the database at once
});

const connectToDatabase = async() => {
    try{
        await pool.getConnection();
        console.log("MySQL connection successful");
    }catch(error){
        console.log("Database connection error");
        console.log(error);
        throw error;
    }
};

export {connectToDatabase, pool};