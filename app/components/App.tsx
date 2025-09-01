"use client";

import { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Camera, Smile, Share, Trash2, LogOut } from "lucide-react";
import { createClient } from '@supabase/supabase-js'
import { usePrivy, useWallets } from '@privy-io/react-auth';
import { ethers } from 'ethers';
import { ImageGrid } from './ImageGrid';
import { initCamera, uploadImage, compressImage, loadExistingPhotos, handleSmileBack, deletePhoto } from '../utils/camera';
import { loadFaceDetectionModels, detectSmileInVideo, SmileDetectionResult } from '../utils/faceDetection';
import GoFundSmiles from './GoFundSmiles';
import { NOUNS_SVG } from '../constants/nouns';
import { SmileMeter } from '@/components/ui/smile-meter';
import { CameraOverlay } from '@/components/ui/camera-overlay';
import { Progress } from '@/components/ui/progress';

// Initialize Supabase client (singleton pattern to avoid multiple instances)
let supabaseInstance: any = null;
const getSupabaseClient = () => {
  if (!supabaseInstance) {
    supabaseInstance = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return supabaseInstance;
};
const supabase = getSupabaseClient();

// Add your contract ABI and address
const CONTRACT_ADDRESS = "0xf5526Ff322FBE97c31160A94A380093151Aa442F";
const CONTRACT_ABI = [
  "function analyzeSmile(string memory photoUrl) external payable",
  "function getOracleFee() external view returns (uint256)",
  "event SmileAnalysisReceived(bytes32 indexed requestId, string photoUrl, uint8 smileScore)"
];

// Add Base network configuration at the top of the file
const BASE_CHAIN_ID = 8453; // Mainnet Base
const BASE_CONFIG = {
  chainId: BASE_CHAIN_ID,
  name: 'Base',
  network: 'base',
  rpcUrls: {
    default: 'https://mainnet.base.org',
    public: 'https://mainnet.base.org',
  },
  blockExplorers: {
    default: { name: 'BaseScan', url: 'https://basescan.org' },
  },
  nativeCurrency: {
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
  },
};

interface Image {
  url: string;
  timestamp: string;
  isLoading: boolean;
  smileCount: number;
  smileScore: number | undefined;
  hasWon: boolean | undefined;
  isNounish: boolean;
}

const App = () => {
  const { login, authenticated, user, logout } = usePrivy();
  const { wallets } = useWallets();
  const [contract, setContract] = useState<ethers.Contract | null>(null);
  const [images, setImages] = useState<Image[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | React.ReactNode>('');
  const [processedImages] = useState(new Set<string>());
  const [nounsFilterEnabled, setNounsFilterEnabled] = useState(false);
  const [smileDetection, setSmileDetection] = useState<SmileDetectionResult>({
    isSmiling: false,
    confidence: 0,
    faceDetected: false
  });
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const savedValue = localStorage.getItem('nounsFilterEnabled') === 'true';
    setNounsFilterEnabled(savedValue);
  }, []);

  useEffect(() => {
    loadExistingPhotos().then(setImages);
    initCamera(videoRef);
    loadFaceDetectionModels(); // Pre-load face detection models
    
    const initContract = async () => {
      if (!authenticated || wallets.length === 0) return;
      
      try {
        const wallet = wallets[0];
        const provider = await wallet.getEthersProvider();
        
        if (!provider) {
          throw new Error('Failed to get provider');
        }

        const network = await provider.getNetwork();
        
        if (network.chainId !== BASE_CHAIN_ID) {
          setUploadStatus('Switching to Base network...');
          try {
            await wallet.switchChain(BASE_CHAIN_ID);
          } catch (switchError: any) {
            if (switchError.code === 4902) {
              try {
                await provider.send('wallet_addEthereumChain', [{
                  chainId: `0x${BASE_CHAIN_ID.toString(16)}`,
                  chainName: BASE_CONFIG.name,
                  nativeCurrency: BASE_CONFIG.nativeCurrency,
                  rpcUrls: [BASE_CONFIG.rpcUrls.default, BASE_CONFIG.rpcUrls.public],
                  blockExplorerUrls: [BASE_CONFIG.blockExplorers.default.url],
                }]);
                await wallet.switchChain(BASE_CHAIN_ID);
              } catch (addError) {
                console.error('Error adding Base chain:', addError);
                throw new Error('Failed to add Base network to wallet');
              }
            } else {
              throw switchError;
            }
          }
        }

        const updatedProvider = await wallet.getEthersProvider();
        const currentNetwork = await updatedProvider.getNetwork();
        if (currentNetwork.chainId !== BASE_CHAIN_ID) {
          throw new Error('Failed to switch to Base network');
        }

        const signer = await updatedProvider.getSigner();
        const smilePleaseContract = new ethers.Contract(
          CONTRACT_ADDRESS,
          CONTRACT_ABI,
          signer
        );
        
        try {
          await smilePleaseContract.getOracleFee();
          setContract(smilePleaseContract);
        } catch (error) {
          console.error('Contract verification failed:', error);
          throw new Error('Failed to connect to contract on Base');
        }
        
        setUploadStatus(''); // Clear any status messages after successful init

        // Add event listener after contract is initialized
        if (smilePleaseContract) {
          smilePleaseContract.on("SmileAnalysisReceived", 
            async (requestId: string, photoUrl: string, smileScore: number) => {
              console.log('Oracle response received:', { requestId, photoUrl, smileScore });
              
              // Clear timeout if Oracle responds
              if ((window as any).currentAnalysisTimeout) {
                clearTimeout((window as any).currentAnalysisTimeout);
                (window as any).currentAnalysisTimeout = null;
              }
              
              // Check if we've already processed this image
              if (processedImages.has(photoUrl)) {
                console.log('Already processed this image, skipping:', photoUrl);
                return;
              }
              processedImages.add(photoUrl);

              const hasWon = smileScore > 3;
              console.log('Smile analysis received:', { requestId, photoUrl, smileScore, hasWon });

              if (hasWon) {
                // Check if image already exists in Supabase
                const { data: existingPhoto } = await supabase
                  .from('photos')
                  .select()
                  .eq('image_url', photoUrl)
                  .single();

                if (!existingPhoto) {
                  // Only insert if photo doesn't exist
                  const isNounish = localStorage.getItem('nounsFilterEnabled') === 'true';
                  const { error } = await supabase
                    .from('photos')
                    .insert({
                      user_id: user!.id,
                      image_url: photoUrl,
                      timestamp: new Date().toISOString(),
                      smile_score: smileScore,
                      is_nounish: isNounish,
                      smile_count: 0
                    });

                  if (error) {
                    console.error('Error saving to Supabase:', error);
                    setUploadStatus('Won tokens but failed to save photo');
                    setTimeout(() => setUploadStatus(''), 3000);
                  }
                }
              }

              setImages(prev => prev.map(img => {
                if (img.url === photoUrl) {
                  return {
                    ...img,
                    isLoading: false,
                    smileScore,
                    hasWon: hasWon,
                    isNounish: nounsFilterEnabled
                  };
                }
                return img;
              }));

              // If not a winning smile, remove it from the array after showing feedback
              if (!hasWon) {
                setTimeout(() => {
                  setImages(prev => prev.filter(img => img.url !== photoUrl));
                }, 3000);
              }

              // Updated feedback messages
              if (hasWon) {
                setUploadStatus(`🎉 Amazing smile! Score: ${smileScore}/5 - You won 0.001 USDC 🎊`);
              } else {
                let message;
                switch(smileScore) {
                  case 1:
                    message = `Come on, show us your teeth! Your smile score: ${smileScore}/5`;
                    break;
                  case 2:
                    message = `Almost there! Give us a bigger smile! Score: ${smileScore}/5`;
                    break;
                  case 3:
                    message = `So close! Just smile a bit more genuinely! Score: ${smileScore}/5`;
                    break;
                  default:
                    message = `Try again with a bigger smile! Score: ${smileScore}/5`;
                }
                setUploadStatus(`${message} `);
              }
              
              // Clear loading state and status
              setLoading(false);
              setTimeout(() => {
                setUploadStatus('');
              }, 3000);
            }
          );
        }
      } catch (error) {
        console.error('Error initializing contract:', error);
        setUploadStatus('Failed to connect to Base network');
        setTimeout(() => setUploadStatus(''), 3000);
      }
    };

    initContract();
    
    // Start real-time smile detection
    const startSmileDetection = () => {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
      
      detectionIntervalRef.current = setInterval(async () => {
        if (videoRef.current && videoRef.current.readyState === 4) {
          const result = await detectSmileInVideo(videoRef.current);
          setSmileDetection(result);
        }
      }, 200); // Check every 200ms
    };
    
    // Start detection after a short delay to ensure video is ready
    const timer = setTimeout(startSmileDetection, 2000);
    
    return () => {
      clearTimeout(timer);
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
      // Cleanup event listener
      if (contract) {
        contract.removeAllListeners("SmileAnalysisReceived");
      }
    };
  }, [authenticated, wallets]);

  useEffect(() => {
    if (nounsFilterEnabled && videoRef.current) {
      const video = videoRef.current;
      const overlay = document.createElement('div');
      overlay.id = 'nouns-overlay';
      overlay.innerHTML = NOUNS_SVG;
      overlay.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        pointer-events: none;
        z-index: 10;
        width: 75%;
        height: 75%;
      `;

      // Add these styles to make the SVG more visible
      const svg = overlay.querySelector('svg');
      if (svg) {
        svg.style.cssText = `
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 80%;
          height: auto;
        `;
      }
      
      video.parentElement?.appendChild(overlay);
      
      return () => {
        document.getElementById('nouns-overlay')?.remove();
      };
    }
  }, [nounsFilterEnabled]);

  const capturePhoto = async () => {
    setLoading(true);
    setUploadStatus('Capturing smile...');
    try {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) return;

      context.translate(canvas.width, 0);
      context.scale(-1, 1);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      setUploadStatus('Processing image...');
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Failed to create blob'));
          }
        }, 'image/jpeg', 0.8);
      });
      
      const compressedBlob = await compressImage(blob);
      setUploadStatus('Keep smiling...');
      const uploadResult = await uploadImage(compressedBlob, user!.id, nounsFilterEnabled);
      
      if (!contract) {
        throw new Error('Smart contract not initialized');
      }

      // Verify network and get oracle fee
      const provider = await wallets[0].getEthersProvider();
      const network = await provider.getNetwork();
      if (network.chainId !== BASE_CHAIN_ID) {
        throw new Error('Please switch to Base network');
      }

      let oracleFee;
      try {
        oracleFee = await contract.getOracleFee();
      } catch (error) {
        console.error('Error getting oracle fee:', error);
        throw new Error('Failed to get oracle fee');
      }

      // Create new image object with loading state and isNounish
      const newImage: Image = {
        url: uploadResult.url,
        timestamp: new Date().toISOString(),
        isLoading: true,
        smileCount: 0,
        smileScore: undefined,
        hasWon: false,
        isNounish: nounsFilterEnabled
      };
      setImages(prev => [newImage, ...prev]);

      // Send transaction to analyze smile
      const tx = await contract.analyzeSmile(uploadResult.url, {
        value: oracleFee,
        gasLimit: 500000
      });

      setUploadStatus('Your smile is being submitted on-chain... 😊');
      const receipt = await tx.wait(1);
      console.log('Transaction confirmed:', receipt);
      
      setUploadStatus('Waiting for AI Oracle response... 🤖 (This may take 30-60 seconds)');
      
      // Add timeout fallback for Oracle response
      const timeoutId = setTimeout(() => {
        console.log('Oracle timeout reached for:', uploadResult.url);
        setImages(prev => prev.map(img => {
          if (img.url === uploadResult.url && img.isLoading) {
            return {
              ...img,
              isLoading: false,
              smileScore: 2, // Default score for timeout
              hasWon: false
            };
          }
          return img;
        }));
        
        setUploadStatus('⚠️ Oracle is slow today - Try again in a few minutes!');
        setLoading(false);
        setTimeout(() => setUploadStatus(''), 5000);
      }, 30000); // Reduced to 30 seconds
      
      // Store timeout ID to clear it if Oracle responds
      (window as any).currentAnalysisTimeout = timeoutId;
    } catch (error) {
      console.error('Error processing photo:', error);
      setUploadStatus(error.message || 'Failed to process photo');
      setTimeout(() => setUploadStatus(''), 3000);
      setLoading(false);
    }
  };

  const handleSmileBackLocal = async (imageUrl: string) => {
    try {
      await handleSmileBack(imageUrl);
      // Update the local state after successful smile back
      setImages(prev => prev.map(img => {
        if (img.url === imageUrl) {
          return {
            ...img,
            smileCount: img.smileCount + 1
          };
        }
        return img;
      }));
    } catch (error) {
      console.error('Error handling smile back:', error);
    }
  };

  const handleDeleteLocal = async (imageUrl: string, userId: string) => {
    try {
      await deletePhoto(imageUrl, userId);
      // Update the local state after successful deletion
      setImages(prev => prev.filter(img => img.url !== imageUrl));
    } catch (error) {
      console.error('Error deleting photo:', error);
    }
  };

  const shimmerStyle = "relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_2s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/60 before:to-transparent";

  const toggleNounsFilter = () => {
    const newValue = !nounsFilterEnabled;
    setNounsFilterEnabled(newValue);
    localStorage.setItem('nounsFilterEnabled', String(newValue));
  };

  return (
    <div className="bg-gradient-to-br from-yellow-100 via-pink-50 to-blue-50 min-h-screen">
      <div className="container mx-auto px-4 py-8 max-w-[1200px]">
        {/* Modern Hero Section */}
        <div className="relative mb-12">
          <div className="bg-gradient-to-br from-[#FFE5E5] via-[#E5F3FF] to-[#F0FFF0] border-[4px] border-black rounded-2xl p-8 shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] max-w-4xl mx-auto">
            <div className="text-center space-y-6">
              <div className="relative">
                <h1 className="text-6xl font-black mb-2 bg-gradient-to-r from-purple-600 via-pink-600 to-blue-600 bg-clip-text text-transparent">
                  Based Smiles AI 🤖
                </h1>
                <div className="absolute -top-2 -right-2 bg-yellow-400 border-2 border-black rounded-full px-3 py-1 text-sm font-bold animate-bounce">
                  LIVE
                </div>
              </div>
              
              <div className="bg-white/90 border-[3px] border-black rounded-xl p-6 transform rotate-1 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                <h2 className="text-2xl font-bold mb-3 text-gray-800">
                  Real-time AI Smile Detection + Crypto Rewards! 
                </h2>
                <div className="flex items-center justify-center gap-2 text-xl font-semibold text-gray-700">
                  Perfect Smile = 0.001
                  <div className="inline-flex items-center justify-center h-7 w-7 bg-blue-500 rounded-full text-white text-sm font-bold border-2 border-black">
                    $
                  </div>
                  USDC on
                  <img 
                    src="https://avatars.githubusercontent.com/u/108554348?v=4" 
                    alt="Base" 
                    className="inline h-7 w-7 border-2 border-black rounded-full" 
                  />
                  Base
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="bg-[#90EE90] border-[3px] border-black rounded-xl p-4 transform -rotate-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-200">
                  <div className="text-3xl mb-2">🎯</div>
                  <div className="text-sm font-bold">Real-time Detection</div>
                </div>
                <div className="bg-[#FFB6C1] border-[3px] border-black rounded-xl p-4 transform rotate-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-200">
                  <div className="text-3xl mb-2">⚡</div>
                  <div className="text-sm font-bold">Instant Rewards</div>
                </div>
                <div className="bg-[#87CEEB] border-[3px] border-black rounded-xl p-4 transform -rotate-1 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-200">
                  <div className="text-3xl mb-2">🔗</div>
                  <div className="text-sm font-bold">On-Chain AI</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Enhanced Camera Interface */}
        <div className="relative mb-8 max-w-[600px] mx-auto">
          <div className="bg-white/50 border-[4px] border-black rounded-2xl p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
            <div className="relative mb-4">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full h-[400px] object-cover border-[3px] border-black rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] bg-black"
              />
              <canvas ref={canvasRef} className="hidden" />
              
              {/* Real-time smile detection overlay */}
              <CameraOverlay 
                isSmiling={smileDetection.isSmiling}
                confidence={smileDetection.confidence}
                faceDetected={smileDetection.faceDetected}
              />
              
              <Button
                onClick={toggleNounsFilter}
                className={`absolute top-4 right-4 bg-white hover:bg-gray-100 text-black font-bold px-3 py-2 border-[3px] border-black rounded-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] text-sm transition-all duration-200 hover:-translate-y-1 ${
                  nounsFilterEnabled ? 'bg-[#90EE90]' : ''
                }`}
              >
                {nounsFilterEnabled ? '🤓 Nounish' : '🤓 Nouns?'}
              </Button>
            </div>
            
            {/* Real-time Smile Detection Meter */}
            <div className="bg-white/90 border-[3px] border-black rounded-xl p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] mb-4">
              <SmileMeter 
                confidence={smileDetection.confidence}
                isSmiling={smileDetection.isSmiling}
                faceDetected={smileDetection.faceDetected}
              />
            </div>
          </div>
        </div>
        <div className="text-center mb-8">
          {authenticated && (
            <div className="flex flex-col items-center gap-4">
              <Button
                onClick={capturePhoto}
                disabled={loading || !smileDetection.faceDetected || !contract}
                className={`
                  text-black font-bold px-10 py-5 border-[4px] border-black rounded-xl text-lg
                  shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-300
                  ${smileDetection.isSmiling && smileDetection.confidence >= 60 && contract
                    ? 'bg-[#90EE90] hover:bg-[#7CDF7C] animate-pulse scale-105' 
                    : 'bg-[#FFB6C1] hover:bg-[#FFA0B4]'
                  }
                  ${loading || !contract ? 'opacity-70' : 'hover:-translate-y-2 hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]'}
                `}
              >
                <Camera className="mr-3 w-6 h-6" />
                {!contract 
                  ? '🔄 Connecting to Base...' 
                  : smileDetection.isSmiling && smileDetection.confidence >= 60 
                    ? '📸 Capture Perfect Smile!' 
                    : '😊 Smile to Enable Capture'
                }
              </Button>
              
              {/* Enhanced Real-time feedback */}
              <div className="space-y-2">
                {smileDetection.faceDetected && (
                  <div className={`
                    px-4 py-2 rounded-full border-2 border-black font-bold text-sm transition-all duration-300
                    ${smileDetection.confidence >= 80 ? 'bg-green-400 animate-bounce' : 
                      smileDetection.confidence >= 60 ? 'bg-blue-400' :
                      smileDetection.confidence >= 40 ? 'bg-yellow-400' : 'bg-red-400'}
                  `}>
                    {smileDetection.confidence >= 80 && "🎯 Perfect smile detected!"}
                    {smileDetection.confidence >= 60 && smileDetection.confidence < 80 && "😊 Great smile!"}
                    {smileDetection.confidence >= 40 && smileDetection.confidence < 60 && "🙂 Good smile!"}
                    {smileDetection.confidence < 40 && "😐 Try smiling bigger!"}
                  </div>
                )}
                
                {!smileDetection.faceDetected && contract && (
                  <div className="px-4 py-2 rounded-full border-2 border-black font-bold text-sm bg-gray-300 animate-pulse">
                    👀 Position your face in the camera
                  </div>
                )}
                
                {!contract && (
                  <div className="px-4 py-2 rounded-full border-2 border-black font-bold text-sm bg-orange-300 animate-pulse">
                    🔄 Initializing smart contract...
                  </div>
                )}
              </div>
            </div>
          )}
          {authenticated ? (
            <div className="text-center mb-4">
              <Button
                onClick={logout}
                className="bg-[#FFB6C1] hover:bg-[#FF9CAE] text-black font-bold px-4 py-2 border-[3px] border-black rounded-lg shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
              >
                <LogOut />
              </Button>
            </div>
          ) : (
            <div className="text-center mb-4">
              <Button
                onClick={login}
                className="bg-[#90EE90] hover:bg-[#7CDF7C] text-black font-bold px-8 py-4 border-[4px] border-black rounded-xl shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-2 hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] transition-all duration-300 text-lg"
              >
                🔗 Connect Wallet to Start Smiling
              </Button>
            </div>
          )}
        </div>

        {authenticated && (
          <GoFundSmiles wallet={wallets[0]} />
        )}

        <ImageGrid 
          images={images}
          authenticated={authenticated}
          userId={user?.id}
          onSmileBack={handleSmileBackLocal}
          onDelete={handleDeleteLocal}
          shimmerStyle={shimmerStyle}
        />
      </div>

      {loading && (
        <div className="fixed top-0 left-0 w-full h-full flex items-center justify-center bg-loading-overlay z-50">
          <Card className="p-8 bg-white">
            <div className="animate-bounce text-4xl mb-4">📸</div>
            <p className="font-bold">{uploadStatus}</p>
          </Card>
        </div>
      )}
    </div>
  );
};
export default App;
