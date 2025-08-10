const express = require("express");
const app = express();
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
app.use(cors());
app.use(express.json());

const admin = require("firebase-admin");
const serviceAccount = require("./firebase-admin-key.json");

const port = process.env.PORT || 3000;

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@wizard67.3vsuwux.mongodb.net/?retryWrites=true&w=majority&appName=Wizard67`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyFirebaseToken = async (req, res, next) => {
  const authHeaders = req.headers?.authorization;

  if (!authHeaders || !authHeaders.startsWith("Bearer ")) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  const token = authHeaders.split(" ")[1];

  try {
    const decoded = await admin.auth().verifyIdToken(token);

    req.decoded = decoded;
    next();
  } catch (error) {
    return res.status(401).send({ message: "unauthorized access" });
  }
};

async function run() {
  try {
    // await client.connect();

    const servicesCollection = client
      .db("e_services_DB")
      .collection("services");
    const bookedCollection = client.db("e_services_DB").collection("booked");

    app.get("/services", async (req, res) => {
      const search = req.query.search || "";
      const query = {
        service_name: { $regex: search, $options: "i" },
      };
      const result = await servicesCollection.find(query).toArray();
      res.send(result);
    });
    app.get("/booked", async (req, res) => {
      const cursor = bookedCollection.find();
      const result = await cursor.toArray();
      res.send(result);
    });

    app.patch("/booked/:id", async (req, res) => {
      const id = req.params.id;

      const filter = { _id: new ObjectId(id) };
      const updatedDoc = {
        $set: {
          serviceStatus: req.body.serviceStatus,
        },
      };
      const result = await bookedCollection.updateOne(filter, updatedDoc);
      res.send(result);
    });

    app.get("/services/email", async (req, res) => {
      const email = req.query.email;

      if (!email) {
        return res.status(400).send("Email query parameter is required!");
      }

      try {
        const cursor = servicesCollection.find({ provider_email: email });
        const result = await cursor.toArray();

        if (result.length === 0) {
          return res.status(404).send("No services found for this email.");
        }

        res.send(result);
      } catch (error) {
        console.error(error);
        res.status(500).send("Internal Server Error");
      }
    });

    app.get("/booked/userEmail", verifyFirebaseToken, async (req, res) => {
      const email = req.query.email;
      if (email !== req.decoded.email) {
        return res.status(403).send({ message: "forbidden access" });
      }
      const query = {
        user_email: email,
      };
      const result = await bookedCollection.find(query).toArray();
      res.send(result);
    });

    app.get("/booked/providerEmail", verifyFirebaseToken, async (req, res) => {
      const email = req.query.email;

      if (email !== req.decoded.email) {
        return res.status(403).send({ message: "forbidden access" });
      }
      const query = {
        provider_email: email,
      };
      const result = await bookedCollection.find(query).toArray();
      res.send(result);
    });

    app.delete("/services/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await servicesCollection.deleteOne(query);
      res.send(result);
    });

    app.put("/services/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updatedService = req.body;
      const updatedDoc = {
        $set: updatedService,
      };
      const result = await servicesCollection.updateOne(
        filter,
        updatedDoc,
        options
      );
      res.send(result);
    });

    app.post("/booked", async (req, res) => {
      const newBookings = {
        ...req.body,
        serviceStatus: "pending",
      };
      const result = await bookedCollection.insertOne(newBookings);
      res.send(result);
    });

    app.get("/services/:id", async (req, res) => {
      const id = req.params.id;

      const query = { _id: new ObjectId(id) };
      const result = await servicesCollection.findOne(query);
      res.send(result);
    });

    app.post("/services", async (req, res) => {
      const newServices = req.body;
      const result = await servicesCollection.insertOne(newServices);
      res.send(result);
    });

    app.get("/dashboard", async (req, res) => {
      try {
        const totalServices = await servicesCollection.countDocuments();
        const totalBookings = await bookedCollection.countDocuments();
        const pendingBookings = await bookedCollection.countDocuments({
          serviceStatus: "pending",
        });
        const completedBookings = await bookedCollection.countDocuments({
          serviceStatus: "completed",
        });

        res.send({
          totalServices,
          totalBookings,
          pendingBookings,
          completedBookings,
        });
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Error fetching dashboard data" });
      }
    });

    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("E-Services Server is Running");
});

app.listen(port, () => {
  console.log(`E-Services Server is running on ${port}`);
});
