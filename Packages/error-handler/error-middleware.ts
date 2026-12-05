import { AppError } from "./index.js"
import { NextFunction, Request,Response } from "express";

export const errorMiddleware = (err :Error , req:Request ,res :Response,next:NextFunction)=>{
    if(err instanceof AppError){
        console.log(`error ${req.method} ${req.url} - ${err.message}`);
        return res.status(err.statusCode).json({
            status:"error",
            message:err.message,
            ...('code' in err && typeof err.code === 'string' ? { code: err.code } : {}),
            ...('maxAllowed' in err && typeof err.maxAllowed === 'number' ? { maxAllowed: err.maxAllowed } : {}),
            ...(err.details && {details:err.details}),
        });
    }

    console.log("Unhandled Error:",err);

    return res.status(500).json({
        error:"Something went wrong. Please try again."
    })
}
