const express = require('express');
const mysql = require('mysql2');
const multer = require('multer');
const sharp = require('sharp');
const bodyParser = require('body-parser');
const cors = require('cors');
const session = require('express-session');
const { OAuth2Client } = require('google-auth-library');
require('dotenv').config();

const app = express();
const CLIENT_ID = '1000899275784-lp1n5a3dfl1pmolqoo9fb3pon536bri1.apps.googleusercontent.com';
const client = new OAuth2Client(CLIENT_ID);

// Middleware
app.use(express.static('frontend'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cors());
app.use(
    session({
        secret: 'Mickey Mouse', // Replace with a securely generated secret
        resave: false,
        saveUninitialized: true,
        cookie: { secure: false }, // Set `true` if using HTTPS
    })
);

// MySQL connection pool
const db = mysql.createPool({
    host: 'localhost',
    user: 'aakash',
    password: 'aakash',
    database: 'cars_db',
    port: 3307,
    connectionLimit: 10,
});

// Configure Multer
const storage = multer.memoryStorage();
const upload = multer({ storage });

// Middleware to protect routes
function isAuthenticated(req, res, next) {
    if (req.session && req.session.user) {
        next();
    } else {
        res.redirect('/index.html');
    }
}

// Endpoint to upload car details
app.post('/upload', isAuthenticated, upload.array('carImages', 10), async (req, res) => {
    const { carName, brand, year, mileage, price, variant } = req.body;

    const carQuery = 'INSERT INTO cars (name, brand, year, mileage, price, variant) VALUES (?, ?, ?, ?, ?, ?)';
    db.query(carQuery, [carName, brand, year, mileage, price, variant], async (err, result) => {
        if (err) {
            console.error('Error inserting car:', err);
            return res.status(500).send('Failed to upload car.');
        }

        const carId = result.insertId;

        try {
            const imagePromises = req.files.map(async (file) => {
                const compressedImage = await sharp(file.buffer)
                    .resize({ width: 800 })
                    .jpeg({ quality: 80 })
                    .toBuffer();

                const imageBase64 = compressedImage.toString('base64');
                return new Promise((resolve, reject) => {
                    const imageQuery = 'INSERT INTO car_images (car_id, image_data) VALUES (?, ?)';
                    db.query(imageQuery, [carId, imageBase64], (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            });

            await Promise.all(imagePromises);
            res.redirect('/upload.html');
        } catch (err) {
            console.error('Error processing images:', err);
            res.status(500).send('Failed to upload car images.');
        }
    });
});

// Endpoint to fetch cars
app.get('/cars', (req, res) => {
    const query = `
        SELECT cars.id, cars.name, cars.brand, cars.year, cars.mileage, cars.price, cars.variant, car_images.image_data
        FROM cars
        JOIN car_images ON cars.id = car_images.car_id
    `;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Error fetching cars:', err);
            return res.status(500).json({ error: 'Failed to fetch cars' });
        }

        const cars = results.reduce((acc, row) => {
            const car = acc.find(car => car.id === row.id);

            if (car) {
                car.images.push(row.image_data);
            } else {
                acc.push({
                    id: row.id,
                    name: row.name,
                    brand: row.brand,
                    year: row.year,
                    mileage: row.mileage,
                    price: row.price,
                    variant: row.variant,
                    images: [row.image_data],
                });
            }

            return acc;
        }, []);

        res.json(cars);
    });
});

// Google Login Endpoint
app.post('/google-login', async (req, res) => {
    const { credential } = req.body;

    try {
        const ticket = await client.verifyIdToken({
            idToken: credential,
            audience: CLIENT_ID,
        });

        const payload = ticket.getPayload();
        const email = payload.email;
        const name = payload.name;
        const googleId = payload.sub;

        const queryCheck = 'SELECT id FROM users WHERE google_id = ? OR email = ?';
        db.query(queryCheck, [googleId, email], (err, results) => {
            if (err) {
                console.error('Database error:', err);
                return res.status(500).send('Database error');
            }

            if (results.length === 0) {
                const queryInsert = 'INSERT INTO users (name, email, google_id) VALUES (?, ?, ?)';
                db.query(queryInsert, [name, email, googleId], (err) => {
                    if (err) {
                        console.error('Database error:', err);
                        return res.status(500).send('Failed to save user');
                    }
                    req.session.user = { email, name };
                    res.redirect('/display.html');
                });
            } else {
                req.session.user = { email, name };
                res.redirect('/display.html');
            }
        });
    } catch (error) {
        console.error('Token verification error:', error);
        res.status(401).send('Invalid token');
    }
});

// Endpoint to fetch user info
app.get('/user-info', (req, res) => {
    if (req.session && req.session.user) {
        res.json(req.session.user);
    } else {
        res.status(401).json({ error: 'Unauthorized' });
    }
});

// Logout Endpoint
app.post('/logout', (req, res) => {
    if (req.session) {
        req.session.destroy(err => {
            if (err) {
                console.error('Logout error:', err);
                res.status(500).send('Logout failed');
            } else {
                res.redirect('/index.html');
            }
        });
    } else {
        res.redirect('/index.html');
    }
});

// Route Protection for Display Page
app.get('/display.html', isAuthenticated, (req, res) => {
    res.sendFile(__dirname + '/frontend/display.html');
});

// Route Protection for Upload Page
app.get('/upload.html', isAuthenticated, (req, res) => {
    res.sendFile(__dirname + '/frontend/upload.html');
});

// Brands Endpoint
app.get('/brands', (req, res) => {
    const brands = ['Toyota', 'Honda', 'BMW', 'Audi'];
    res.json(brands);
});

// Start the server
app.listen(2542, () => {
    console.log('Server is running on http://localhost:2542');
});
