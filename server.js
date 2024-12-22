const express = require('express');
const mysql = require('mysql2');
const multer = require('multer');
const sharp = require('sharp');
const app = express();
const bodyParser = require('body-parser');
const cors = require('cors');
//const express = require('express');
const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client('1000899275784-lp1n5a3dfl1pmolqoo9fb3pon536bri1.apps.googleusercontent.com');

app.use(express.static('frontend'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cors());



// Create a MySQL connection pool
const db = mysql.createPool({
    host: 'localhost',
    user: 'aakash',
    password: 'aakash',
    database: 'cars_db',
    port: 3307,
    connectionLimit: 10
});

// Configure Multer
const storage = multer.memoryStorage();
const upload = multer({ storage });

// Endpoint to upload car details
app.post('/upload', upload.array('carImages', 10), async (req, res) => {
    const { carName, brand, year, mileage, price, variant } = req.body;

    // Insert car details
    const carQuery = 'INSERT INTO cars (name, brand, year, mileage, price, variant) VALUES (?, ?, ?, ?, ?, ?)';
    db.query(carQuery, [carName, brand, year, mileage, price, variant], async (err, result) => {
        if (err) {
            console.error('Error inserting car:', err);
            return res.status(500).send('Failed to upload car.');
        }

        const carId = result.insertId;

        try {
            // Insert images
            const imagePromises = req.files.map(async (file) => {
                const compressedImage = await sharp(file.buffer)
                    .resize({ width: 800 }) // Resize to a max width of 800px
                    .jpeg({ quality: 80 }) // Compress to 80% quality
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
            res.send(`<script>alert('Car and images uploaded successfully.'); window.location.href = '/upload.html';</script>`);
        } catch (err) {
            console.error('Error processing images:', err);
            res.status(500).send(`<script>alert('Failed to upload car images.'); window.location.href = '/upload.html';</script>`);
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
                    images: [row.image_data]
                });
            }

            return acc;
        }, []);

        res.json(cars);
    });
});

app.post('/google-login', async (req, res) => {
    const { credential } = req.body;

    try {
        const ticket = await client.verifyIdToken({
            idToken: credential,
            audience: '1000899275784-lp1n5a3dfl1pmolqoo9fb3pon536bri1.apps.googleusercontent.com',
        });
        const payload = ticket.getPayload();
        const userId = payload.sub;
        const email = payload.email;

        // Check if the user exists in your database or create a new record
        res.json({ success: true, userId, email });
    } catch (error) {
        console.error('Error verifying Google token:', error);
        res.status(401).json({ success: false, message: 'Invalid token' });
    }
});
// Endpoint to fetch brands
app.get('/brands', (req, res) => {
    const brands = ['Toyota', 'Honda', 'BMW', 'Audi'];
    res.json(brands);
});

// Start the server
app.listen(2542, () => {
    console.log('Server is running on http://localhost:2542');
});
