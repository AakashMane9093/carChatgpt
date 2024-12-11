const express = require('express');
const mysql = require('mysql2');
const multer = require('multer');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

const app = express();
const port = 2542; // Port for the Node.js server

// Enable CORS for all routes
app.use(cors());

// Middleware for parsing JSON and URL-encoded data
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// MySQL connection
const db = mysql.createConnection({
    host: 'localhost',
    user: 'aakash',
    password: 'aakash',
    database: 'cars_db',
    port: 3307,
});

// Connect to MySQL
db.connect((err) => {
    if (err) {
        console.error('Error connecting to MySQL:', err);
        return;
    }
    console.log('Connected to MySQL database.');
});

// Serve static files from the 'frontend' directory
app.use(express.static(path.join(__dirname, 'frontend')));

// API to handle file uploads
const storage = multer.memoryStorage(); // Store files in memory
const upload = multer({ storage });

app.post('/upload', upload.single('carImage'), (req, res) => {
    const { carName, brand, year, mileage, price } = req.body;
    const imageBuffer = req.file.buffer; // Image as a Buffer object

    // Convert image to base64
    const imageBase64 = imageBuffer.toString('base64');

    const query = `
        INSERT INTO cars (name, brand, year, mileage, price, image_data)
        VALUES (?, ?, ?, ?, ?, ?)
    `;
    const values = [carName, brand, year, mileage, price, imageBase64];

    db.query(query, values, (err, result) => {
        if (err) {
            console.error('Error inserting car:', err);
            return res.status(500).send('Failed to upload car.');
        }
        res.send('Car uploaded successfully.');
    });
});

// API to retrieve all cars
app.get('/cars', (req, res) => {
    const query = `SELECT * FROM cars`;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Error retrieving cars:', err);
            return res.status(500).send('Failed to retrieve cars.');
        }

        // Convert image_data from Buffer to base64 string
        const formattedResults = results.map(car => {
            if (car.image_data) {
                car.image_data = car.image_data.toString('base64');
            }
            return car;
        });

        res.json(formattedResults);
    });
});


// Serve 'index.html' at the root
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

// Start the server
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
