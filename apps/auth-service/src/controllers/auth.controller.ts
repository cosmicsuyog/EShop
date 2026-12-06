// Register a new user
import { NextFunction, Request, Response } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  checkOtpRestrictions,
  consumePasswordResetGrant,
  getPasswordResetGrantUserId,
  PASSWORD_RESET_COOKIE_NAME,
  PASSWORD_RESET_COOKIE_PATH,
  sendOtp,
  trackOtpRequests,
  verifyOtp,
  validationRegistrationData,
  handleForgotPassword,
  verifyForgotPasswordOtp,
} from '../utils/auth.helper';
import prisma from '@packages/libs/prisma/index.js';
import {
  AppError,
  AuthError,
  ForbiddenError,
  ValidationError,
} from '@packages/error-handler/index';
import bcrypt from "bcryptjs"
import { setUserSessionCookies } from '../utils/cookies/setCookies';
import {
  REFRESH_TOKEN_TTL_SECONDS,
  signAdminToken,
  signUserToken,
} from '../utils/sessionTokens';
import redis from 'Packages/libs/redis';
import { trustedUserInterfaceOrigin } from '../utils/trustedOrigin';
import {
  googleSignInNonceKey,
  verifyGoogleIdentityToken,
} from '../utils/googleIdentity';

export const loginAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return next(new ValidationError('Email and password are required.'));
    const user = await prisma.users.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
    if (!user || user.role !== 'admin' || !user.password || !(await bcrypt.compare(password, user.password))) {
      return next(new AuthError('Invalid credentials'));
    }
    if (redis.status !== 'ready') return next(new AppError('Admin sign-in is temporarily unavailable.', 503));
    const sessionId = randomUUID();
    const accessToken = signAdminToken(user.id, 'access', process.env.ACCESS_TOKEN_SECRET ?? '', sessionId, user.sessionVersion ?? 0);
    const refreshToken = signAdminToken(user.id, 'refresh', process.env.REFRESH_TOKEN_SECRET ?? '', sessionId, user.sessionVersion ?? 0);
    await redis.set(`admin_refresh_session:${sessionId}`, user.id, 'EX', REFRESH_TOKEN_TTL_SECONDS);
    const cookieOptions = { httpOnly: true, secure: true, sameSite: 'none' as const, path: '/' };
    res.clearCookie('seller-access-token', cookieOptions);
    res.clearCookie('seller-refresh-token', cookieOptions);
    res.cookie('accessToken', accessToken, cookieOptions);
    res.cookie('refreshToken', refreshToken, { ...cookieOptions, maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000 });
    return res.json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { return next(error); }
};

export const changePassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.authenticatedUser?.id;
    const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
    if (!userId || typeof currentPassword !== 'string' || typeof newPassword !== 'string' || typeof confirmPassword !== 'string') {
      return next(new ValidationError('Current password, new password and confirmation are required.'));
    }
    if (newPassword !== confirmPassword) return next(new ValidationError('Passwords do not match.'));
    if (newPassword.length < 8 || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return next(new ValidationError('New password must be at least 8 characters and include lowercase, uppercase and a number.'));
    }
    const user = await prisma.users.findUnique({ where: { id: userId }, select: { id: true, password: true } });
    if (!user?.password || !(await bcrypt.compare(currentPassword, user.password))) return next(new AuthError('Current password is incorrect.'));
    if (await bcrypt.compare(newPassword, user.password)) return next(new ValidationError('Choose a password different from your current password.'));
    await prisma.users.update({ where: { id: userId }, data: { password: await bcrypt.hash(newPassword, 10), sessionVersion: { increment: 1 } } });
    return res.json({ message: 'Password updated successfully' });
  } catch (error) { return next(error); }
};


export const userRegistration = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    validationRegistrationData(req.body, 'user');
    const name = req.body.name.trim();
    const email = req.body.email.trim().toLowerCase();

    const existingUser = await prisma.users.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (existingUser) {
      return next(new ValidationError('User already exists with this email!'));
    }

    await checkOtpRestrictions(email);
    await trackOtpRequests(email);
    await sendOtp(name, email, 'user-activation-mail');

    res.status(200).json({
      message: 'OTP sent to email. Please verify your account.',
    });
  } catch (error) {
    return next(error);
  }
};

// verify user with otp
export const verifyUser = async(req:Request,res:Response,next:NextFunction) => {
  try {
    const email = typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if(!email || !otp || !password || !name){
      return next(new ValidationError("All fields are required!"));
    }

     const existingUser = await prisma.users.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      })

      if(existingUser){
        return next(new ValidationError("User already exist with this email!"))
      }
    await verifyOtp(email, otp);
    const hashedPassword = await bcrypt.hash(password,10); 

    await prisma.users.create({
      data:{name,email,password:hashedPassword}
    });

    res.status(201).json({
      sucess:true,
      message:"User registered successfully",
    })

    
  } catch (error) {
    return next(error)
  }
}


// login user
export const loginUser = async(req:Request,res:Response,next:NextFunction)=>{
  try{
    if (req.body?.rememberMe !== undefined && typeof req.body.rememberMe !== 'boolean') {
      return next(new ValidationError('Remember me must be true or false.'));
    }
    const rememberMe = req.body?.rememberMe === true;
    const email = typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : '';
    const password = typeof req.body?.password === 'string'
      ? req.body.password
      : '';
    if(!email || !password){
      return next(new ValidationError("Email and password are required!"))
    }
    const user = await prisma.users.findUnique({ where: { email } }) ??
      await prisma.users.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });

    if(!user) return next(new AuthError("Invalid email or password."));

    // verify password
    const isMatch = user.password
      ? await bcrypt.compare(password, user.password)
      : false;
    if(!isMatch){
      return next(new AuthError("Invalid email or password."));
    }

    if (redis.status !== 'ready') {
      return next(
        new AppError(
          'Sign-in is temporarily unavailable because a secure session could not be created. Please try again shortly.',
          503
        )
      );
    }

    // generate access and refresh token 
    const sessionId = randomUUID();
    const sessionVersion = user.sessionVersion ?? 0;
    const accessToken = signUserToken(
      user.id,
      'access',
      process.env.ACCESS_TOKEN_SECRET as string,
      sessionId,
      sessionVersion,
      rememberMe
    );
    const refreshToken = signUserToken(
      user.id,
      'refresh',
      process.env.REFRESH_TOKEN_SECRET as string,
      sessionId,
      sessionVersion,
      rememberMe
    );
    try {
      await redis.set(
        `user_refresh_session:${sessionId}`,
        user.id,
        'EX',
        REFRESH_TOKEN_TTL_SECONDS
      );
    } catch {
      console.error('Could not persist the customer session.');
      return next(
        new AppError(
          'Sign-in is temporarily unavailable because a secure session could not be created. Please try again shortly.',
          503
        )
      );
    }
    // store the refresh and access token in an httpOnly secure cookie
    setUserSessionCookies(res, accessToken, refreshToken, rememberMe);

    res.status(200).json({
      message:"Login successful",
      user:{
        id:user.id,
        email:user.email,
        name:user.name
      }
     
    })
  } catch(error){
    return next(error)
  }
}

export const createGoogleSignInChallenge = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (req.get('origin') !== trustedUserInterfaceOrigin) {
    return next(
      new ForbiddenError('Google sign-in requests must come from the storefront.')
    );
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return next(new AppError('Google sign-in has not been configured.', 503));
  }
  if (redis.status !== 'ready') {
    return next(
      new AppError('Google sign-in is temporarily unavailable. Please try again shortly.', 503)
    );
  }

  try {
    const nonce = randomBytes(32).toString('base64url');
    await redis.set(googleSignInNonceKey(nonce), '1', 'EX', 300);
    return res.status(200).json({ nonce });
  } catch {
    return next(
      new AppError('Google sign-in is temporarily unavailable. Please try again shortly.', 503)
    );
  }
};

export const loginUserWithGoogle = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (req.get('origin') !== trustedUserInterfaceOrigin) {
    return next(
      new ForbiddenError('Google sign-in requests must come from the storefront.')
    );
  }

  try {
    if (req.body?.rememberMe !== undefined && typeof req.body.rememberMe !== 'boolean') {
      return next(new ValidationError('Remember me must be true or false.'));
    }
    const rememberMe = req.body?.rememberMe === true;
    if (redis.status !== 'ready') {
      return next(
        new AppError(
          'Sign-in is temporarily unavailable because a secure session could not be created. Please try again shortly.',
          503
        )
      );
    }

    const identity = await verifyGoogleIdentityToken(
      req.body?.credential,
      req.body?.nonce
    );
    const nonceConsumed = Number(
      await redis.eval(
        `
          if redis.call('GET', KEYS[1]) ~= '1' then
            return 0
          end
          return redis.call('DEL', KEYS[1])
        `,
        1,
        googleSignInNonceKey(req.body.nonce)
      )
    );
    if (nonceConsumed !== 1) {
      return next(
        new AuthError('Google sign-in expired. Please try again.')
      );
    }

    let user = await prisma.users.findUnique({
      where: { googleId: identity.googleId },
    });

    if (!user) {
      const emailUsers = await prisma.users.findMany({
        where: { email: { equals: identity.email, mode: 'insensitive' } },
        take: 2,
      });
      if (emailUsers.length > 1) {
        throw new AuthError(
          'This email matches multiple EShop accounts. Please contact support.'
        );
      }
      const emailUser = emailUsers[0] ?? null;

      if (emailUser) {
        if (emailUser.googleId && emailUser.googleId !== identity.googleId) {
          throw new AuthError(
            'This email is already linked to a different Google account.'
          );
        }
        if (emailUser.googleId === identity.googleId) {
          user = emailUser;
        } else {
          try {
            user = await prisma.users.update({
              where: { id: emailUser.id },
              data: { googleId: identity.googleId },
            });
          } catch (error) {
            user = await prisma.users.findUnique({
              where: { googleId: identity.googleId },
            });
            if (!user) throw error;
          }
        }
      } else {
        try {
          user = await prisma.users.create({
            data: {
              email: identity.email,
              googleId: identity.googleId,
              name: identity.name,
              password: null,
              following: [],
            },
          });
        } catch (error) {
          // A concurrent request may have created this Google or verified email.
          user = await prisma.users.findUnique({
            where: { googleId: identity.googleId },
          });
          if (!user) {
            const concurrentEmailUsers = await prisma.users.findMany({
              where: { email: { equals: identity.email, mode: 'insensitive' } },
              take: 2,
            });
            if (concurrentEmailUsers.length > 1) {
              throw new AuthError(
                'This email matches multiple EShop accounts. Please contact support.'
              );
            }
            const concurrentEmailUser = concurrentEmailUsers[0] ?? null;
            if (concurrentEmailUser && !concurrentEmailUser.googleId) {
              user = await prisma.users.update({
                where: { id: concurrentEmailUser.id },
                data: { googleId: identity.googleId },
              });
            } else if (concurrentEmailUser?.googleId === identity.googleId) {
              user = concurrentEmailUser;
            } else if (concurrentEmailUser?.googleId) {
              throw new AuthError(
                'This email is already linked to a different Google account.'
              );
            }
          }
          if (!user) throw error;
        }
      }
    }

    if (!user) {
      return next(
        new AppError('Google sign-in could not create your account. Please try again.', 500)
      );
    }

    if (redis.status !== 'ready') {
      return next(
        new AppError(
          'Sign-in is temporarily unavailable because a secure session could not be created. Please try again shortly.',
          503
        )
      );
    }

    const sessionId = randomUUID();
    const sessionVersion = user.sessionVersion ?? 0;
    const accessToken = signUserToken(
      user.id,
      'access',
      process.env.ACCESS_TOKEN_SECRET ?? '',
      sessionId,
      sessionVersion,
      rememberMe
    );
    const refreshToken = signUserToken(
      user.id,
      'refresh',
      process.env.REFRESH_TOKEN_SECRET ?? '',
      sessionId,
      sessionVersion,
      rememberMe
    );

    try {
      await redis.set(
        `user_refresh_session:${sessionId}`,
        user.id,
        'EX',
        REFRESH_TOKEN_TTL_SECONDS
      );
    } catch {
      console.error('Could not persist the customer Google session.');
      return next(
        new AppError(
          'Sign-in is temporarily unavailable because a secure session could not be created. Please try again shortly.',
          503
        )
      );
    }

    setUserSessionCookies(res, accessToken, refreshToken, rememberMe);

    return res.status(200).json({
      message: 'Login successful',
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (error) {
    return next(error);
  }
};


// user forgot password 

export const userForgotPassword = async(req :Request,res:Response,next:NextFunction)=>{
    await handleForgotPassword(req,res,next,'user');
}

// verify forgot password OTP 
export const verifyUserForgetPassword = async(
  req:Request,
  res:Response,
  next:NextFunction
)  =>{
  await verifyForgotPasswordOtp(req,res,next);
}

// Reset user password 
export const resetUserPassword = async(
  req:Request,
  res:Response,
  next:NextFunction
)=>{
  try {
    if (req.get('origin') !== trustedUserInterfaceOrigin) {
      return next(
        new ForbiddenError('Password reset requests must come from the storefront.')
      );
    }

    const token = req.cookies?.[PASSWORD_RESET_COOKIE_NAME];
    const { newPassword } = req.body ?? {};
    if (
      typeof token !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword, 'utf8') > 72
    ) {
      return next(
        new ValidationError(
          'The reset request is invalid or expired, or the password does not meet the requirements.'
        )
      );
    }

    const userId = await getPasswordResetGrantUserId(token);
    if (!userId) {
      return next(
        new ValidationError('The reset request is invalid or expired. Request a new code.')
      );
    }

    const user = await prisma.users.findUnique({ where: { id: userId } });
    if (!user) {
      return next(
        new ValidationError('The reset request is invalid or expired. Request a new code.')
      );
    }

    if (user.password && (await bcrypt.compare(newPassword, user.password))) {
      return next(
        new ValidationError('Choose a password different from your current password.')
      );
    }

    const consumedUserId = await consumePasswordResetGrant(token, user.id);
    if (consumedUserId !== user.id) {
      return next(
        new ValidationError('The reset request is invalid or expired. Request a new code.')
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.users.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        sessionVersion: { increment: 1 },
      },
    });

    res.clearCookie(PASSWORD_RESET_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: PASSWORD_RESET_COOKIE_PATH,
    });

    return res.status(200).json({ message: 'Password reset successfully.' });
  } catch (error) {
    return next(error);
  }
}
