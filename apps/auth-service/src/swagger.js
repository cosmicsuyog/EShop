import swaggerAutogen from "swagger-autogen";

const doc = {
    info:{
        title:"Auth Service API",
        description:"Authentication, seller onboarding, cart, Stripe Connect, and session APIs.",
        version:"1.0.0",
    },
    host:"localhost:6001",
    basePath:"/api",
    schemes:["http"],
    consumes:["application/json"],
    produces:["application/json"],
    securityDefinitions:{
        bearerAuth:{
            type:"apiKey",
            name:"Authorization",
            in:"header",
            description:"Use the access token as: Bearer <token>",
        },
    },
    tags:[
        {name:"Customer authentication"},
        {name:"Seller authentication"},
        {name:"Sessions"},
        {name:"Cart"},
        {name:"Stripe Connect"},
    ],
    
}

const outputFile = "./swagger-output.json";
const endpointsFiles = ["./routes/auth.router.ts"];

swaggerAutogen(outputFile,endpointsFiles,doc);
