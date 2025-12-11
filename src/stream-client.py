"""
Screen Capture Streaming Client
Receives and displays screen captures and audio from server
"""
import asyncio
import logging
import json
import struct
import io
from datetime import datetime
from pathlib import Path
import tkinter as tk
from tkinter import ttk
from PIL import Image, ImageTk
import sounddevice as sd
import numpy as np

# Configure logging
log_dir = Path("logs")
log_dir.mkdir(exist_ok=True)
log_file = log_dir / f"client_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log"

logging.basicConfig(
    level=logging.DEBUG,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(log_file),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)


class StreamingClient:
    """Client that receives and displays stream from server"""
    
    def __init__(self, host='localhost', port=9999):
        logger.info(f"Initializing StreamingClient, connecting to {host}:{port}")
        self.host = host
        self.port = port
        self.running = False
        
        # Audio configuration
        self.CHUNK = 1024
        self.CHANNELS = 1
        self.RATE = 44100
        
        logger.info(f"Audio config: RATE={self.RATE}, CHANNELS={self.CHANNELS}, CHUNK={self.CHUNK}")
        
        # Initialize audio
        self.audio_stream = None
        logger.info("Audio system initialized")
        
        # UI elements
        self.root = None
        self.image_label = None
        self.status_label = None
        self.current_image = None
        
        # Statistics
        self.screenshot_count = 0
        self.audio_chunk_count = 0
        self.bytes_received = 0
        
    def setup_ui(self, window_info):
        """Setup the UI for displaying stream"""
        logger.info(f"Setting up UI with window info: {window_info}")
        
        # Clear existing widgets
        for widget in self.root.winfo_children():
            widget.destroy()
        
        self.root.title(f"Streaming: {window_info.get('title', 'Unknown')}")
        self.root.geometry("900x700")
        
        # Main frame
        main_frame = ttk.Frame(self.root, padding="10")
        main_frame.grid(row=0, column=0, sticky=(tk.W, tk.E, tk.N, tk.S))
        
        # Title
        title_text = f"Receiving stream: {window_info.get('title', 'Unknown')}"
        ttk.Label(main_frame, text=title_text, 
                 font=('Arial', 12, 'bold')).grid(row=0, column=0, pady=5)
        
        # Image display area
        image_frame = ttk.Frame(main_frame, relief="sunken", borderwidth=2)
        image_frame.grid(row=1, column=0, pady=10, sticky=(tk.W, tk.E, tk.N, tk.S))
        
        self.image_label = ttk.Label(image_frame, text="Waiting for screenshot...")
        self.image_label.pack(expand=True, fill=tk.BOTH, padx=10, pady=10)
        
        # Status area
        status_frame = ttk.LabelFrame(main_frame, text="Status", padding="10")
        status_frame.grid(row=2, column=0, pady=10, sticky=(tk.W, tk.E))
        
        self.status_label = ttk.Label(status_frame, text="Connected to server...", 
                                     font=('Arial', 10))
        self.status_label.pack()
        
        # Configure grid weights
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(0, weight=1)
        main_frame.columnconfigure(0, weight=1)
        main_frame.rowconfigure(1, weight=1)
        
        logger.info("UI setup complete")
    
    def update_image(self, img_data):
        """Update displayed image"""
        try:
            logger.debug(f"Updating image, data size: {len(img_data)} bytes")
            img = Image.open(io.BytesIO(img_data))
            
            # Resize to fit window if needed
            max_width = 850
            max_height = 500
            img.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
            
            # Convert to PhotoImage
            photo = ImageTk.PhotoImage(img)
            
            # Update label using after() to ensure it runs in main thread
            self.root.after(0, self._update_image_label, photo)
            
            self.screenshot_count += 1
            logger.info(f"Screenshot #{self.screenshot_count} displayed")
            
            # Update status using after() to ensure it runs in main thread
            status_text = (f"Screenshots: {self.screenshot_count} | "
                          f"Audio chunks: {self.audio_chunk_count} | "
                          f"Data received: {self.bytes_received / 1024 / 1024:.2f} MB")
            self.root.after(0, self._update_status_label, status_text)
            
        except Exception as e:
            logger.error(f"Error updating image: {e}")
    
    def _update_image_label(self, photo):
        """Update image label in main thread"""
        self.image_label.config(image=photo, text="")
        self.image_label.image = photo  # Keep reference
    
    def _update_status_label(self, text):
        """Update status label in main thread"""
        self.status_label.config(text=text)
    
    def play_audio(self, audio_data):
        """Play received audio data"""
        try:
            if self.audio_stream is None:
                logger.info("Opening audio output stream")
                self.audio_stream = sd.OutputStream(
                    channels=self.CHANNELS,
                    samplerate=self.RATE,
                    blocksize=self.CHUNK
                )
                self.audio_stream.start()
            
            # Convert bytes to float32 numpy array
            audio_array = np.frombuffer(audio_data, dtype=np.int16)
            audio_float = audio_array.astype(np.float32) / 32767.0
            audio_float = audio_float.reshape(-1, self.CHANNELS)
            
            self.audio_stream.write(audio_float)
            self.audio_chunk_count += 1
            
            if self.audio_chunk_count % 100 == 0:
                logger.debug(f"Audio chunk #{self.audio_chunk_count} played")
            
        except Exception as e:
            logger.error(f"Error playing audio: {e}")
    
    async def receive_data(self, reader):
        """Receive and process data from server"""
        logger.info("Starting data reception loop")
        
        while self.running:
            try:
                # Read message type
                msg_type_data = await reader.readexactly(1)
                msg_type = struct.unpack('!B', msg_type_data)[0]
                
                # Read data length
                length_data = await reader.readexactly(4)
                data_length = struct.unpack('!I', length_data)[0]
                
                logger.debug(f"Receiving message type {msg_type}, length {data_length}")
                
                # Read data
                data = await reader.readexactly(data_length)
                self.bytes_received += len(data) + 5
                
                if msg_type == 0:  # Audio
                    self.play_audio(data)
                elif msg_type == 1:  # Screenshot
                    logger.info(f"Received screenshot, size: {data_length} bytes")
                    if self.root and self.image_label:
                        try:
                            self.root.after(0, lambda d=data: self.update_image(d))
                        except Exception as e:
                            logger.error(f"Error scheduling image update: {e}")
                else:
                    logger.warning(f"Unknown message type: {msg_type}")
                
            except asyncio.IncompleteReadError as e:
                logger.error(f"Connection closed: {e}")
                break
            except Exception as e:
                logger.error(f"Error receiving data: {e}")
                break
        
        logger.info("Data reception loop ended")
    
    async def connect_and_receive(self):
        """Connect to server and start receiving"""
        logger.info(f"Connecting to {self.host}:{self.port}")
        
        try:
            reader, writer = await asyncio.open_connection(self.host, self.port)
            logger.info("Connected to server")
            
            # Receive window info
            length_data = await reader.readexactly(4)
            info_length = struct.unpack('!I', length_data)[0]
            info_json = await reader.readexactly(info_length)
            window_info = json.loads(info_json.decode())
            logger.info(f"Received window info: {window_info}")
            
            # Setup UI in main thread (wait until root exists)
            while self.root is None:
                await asyncio.sleep(0.1)
            
            self.root.after(0, lambda: self.setup_ui(window_info))
            
            # Wait for UI to be ready
            while self.image_label is None:
                await asyncio.sleep(0.1)
            
            # Start receiving data
            await self.receive_data(reader)
            
        except Exception as e:
            logger.error(f"Connection error: {e}", exc_info=True)
            print(f"Error connecting to server: {e}")
        finally:
            logger.info("Closing connection")
            if self.audio_stream:
                self.audio_stream.stop()
                self.audio_stream.close()
                logger.info("Audio stream closed")
    
    def start(self):
        """Start the client"""
        logger.info("="*60)
        logger.info("Screen Capture Streaming Client Starting")
        logger.info("="*60)
        
        self.running = True
        
        # Create minimal UI
        self.root = tk.Tk()
        self.root.title("Connecting to server...")
        self.root.geometry("400x200")
        
        frame = ttk.Frame(self.root, padding="20")
        frame.pack(expand=True)
        
        ttk.Label(frame, text="Connecting to server...", 
                 font=('Arial', 12)).pack(pady=20)
        self.status_label = ttk.Label(frame, text="Please wait...", 
                                     font=('Arial', 10))
        self.status_label.pack()
        
        # Start async loop in separate thread
        def run_async_loop():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            try:
                loop.run_until_complete(self.connect_and_receive())
            except Exception as e:
                logger.error(f"Error in async loop: {e}")
            finally:
                loop.close()
        
        import threading
        thread = threading.Thread(target=run_async_loop, daemon=True)
        thread.start()
        
        # Handle window close
        def on_closing():
            logger.info("Client window closing")
            self.running = False
            self.root.destroy()
        
        self.root.protocol("WM_DELETE_WINDOW", on_closing)
        
        logger.info("Starting UI main loop")
        print(f"\n{'='*60}")
        print(f"Client connecting to {self.host}:{self.port}")
        print(f"{'='*60}\n")
        
        self.root.mainloop()
        
        logger.info("Client stopped")


def main():
    """Main entry point"""
    client = StreamingClient()
    client.start()


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        logger.error(f"Fatal error: {e}", exc_info=True)
        print(f"Error: {e}")
