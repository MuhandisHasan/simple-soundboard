// Soundboard App Script with IndexedDB
let sounds = []; // Global variable to hold sounds
let db; // Global variable to hold database reference

document.addEventListener('DOMContentLoaded', () => {
    const audioFileInput = document.getElementById('audioFile');
    const addButton = document.getElementById('addButton');
    const audioContainer = document.getElementById('audioContainer');
    
    // Store audio objects in memory
    let audioObjects = {};
    
    // Open IndexedDB
    const request = indexedDB.open('SoundboardDB', 1);
    
    request.onerror = function(event) {
        console.error('Database error:', event.target.error);
    };
    
    request.onsuccess = function(event) {
        db = event.target.result;
        loadSoundsFromDB().then(() => {
            renderAudioCards();
        });
    };
    
    request.onupgradeneeded = function(event) {
        db = event.target.result;
        // Create object store for sounds if it doesn't exist
        if (!db.objectStoreNames.contains('sounds')) {
            const objectStore = db.createObjectStore('sounds', { keyPath: 'id' });
            objectStore.createIndex('name', 'name', { unique: false });
        }
    };
    
    // Function to load sounds from IndexedDB
    async function loadSoundsFromDB() {
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['sounds'], 'readonly');
            const objectStore = transaction.objectStore('sounds');
            const getAllRequest = objectStore.getAll();
            
            getAllRequest.onsuccess = function() {
                sounds = getAllRequest.result;
                resolve();
            };
            
            getAllRequest.onerror = function() {
                reject(getAllRequest.error);
            };
        });
    }
    
    // Function to save sound to IndexedDB
    function saveSoundToDB(sound) {
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['sounds'], 'readwrite');
            const objectStore = transaction.objectStore('sounds');
            const request = objectStore.add(sound);
            
            request.onsuccess = () => {
                resolve(request.result);
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }
    
    // Function to delete sound from IndexedDB
    function deleteSoundFromDB(id) {
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['sounds'], 'readwrite');
            const objectStore = transaction.objectStore('sounds');
            const request = objectStore.delete(id);
            
            request.onsuccess = () => {
                resolve();
            };
            
            request.onerror = () => {
                reject(request.error);
            };
        });
    }
    
    // Function to render audio cards
    function renderAudioCards() {
        audioContainer.innerHTML = '';
        
        sounds.forEach((sound, index) => {
            const card = document.createElement('div');
            card.className = 'bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow duration-200';
            
            card.innerHTML = `
                <div class="p-4">
                    <h3 class="text-lg font-semibold text-gray-800 truncate">${sound.name}</h3>
                </div>
                <div class="p-4 border-t border-gray-200">
                    <div class="flex items-center justify-between mb-2">
                        <span class="text-xs text-gray-500" id="currentTime-${sound.id}">00:00</span>
                        <span class="text-xs text-gray-500" id="totalTime-${sound.id}">00:00</span>
                    </div>
                    <input 
                        type="range" 
                        id="progress-${sound.id}" 
                        min="0" 
                        max="100" 
                        value="0" 
                        class="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    >
                    <div class="flex mt-3 space-x-2">
                        <button 
                            id="playBtn-${sound.id}" 
                            class="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-md text-sm font-medium transition duration-200"
                        >
                            Play
                        </button>
                        <button 
                            id="deleteBtn-${sound.id}" 
                            class="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 px-4 rounded-md text-sm font-medium transition duration-200"
                        >
                            Delete
                        </button>
                    </div>
                </div>
            `;
            
            audioContainer.appendChild(card);
            
            // Get elements for this card
            const playBtn = document.getElementById(`playBtn-${sound.id}`);
            const deleteBtn = document.getElementById(`deleteBtn-${sound.id}`);
            const progressBar = document.getElementById(`progress-${sound.id}`);
            const currentTimeEl = document.getElementById(`currentTime-${sound.id}`);
            const totalTimeEl = document.getElementById(`totalTime-${sound.id}`);
            
            // Create audio element for this sound
            const audio = new Audio();
            const blob = new Blob([new Uint8Array(sound.fileData)], { type: sound.fileType });
            const objectUrl = URL.createObjectURL(blob);
            audio.src = objectUrl;
            audioObjects[sound.id] = { audio, objectUrl };
            
            // Set up audio event listeners
            audio.addEventListener('loadedmetadata', () => {
                totalTimeEl.textContent = formatTime(audio.duration);
            });
            
            audio.addEventListener('timeupdate', () => {
                const percent = (audio.currentTime / audio.duration) * 100;
                progressBar.value = percent;
                currentTimeEl.textContent = formatTime(audio.currentTime);
            });
            
            // Play/Pause functionality
            let isPlaying = false;
            playBtn.addEventListener('click', () => {
                if (isPlaying) {
                    audio.pause();
                    playBtn.textContent = 'Play';
                    isPlaying = false;
                } else {
                    audio.play();
                    playBtn.textContent = 'Pause';
                    isPlaying = true;
                    
                    // Reset button text when audio ends
                    audio.onended = () => {
                        playBtn.textContent = 'Play';
                        isPlaying = false;
                    };
                }
            });
            
            // Progress bar change
            progressBar.addEventListener('input', () => {
                const time = (audio.duration * progressBar.value) / 100;
                audio.currentTime = time;
            });
            
            // Click on the whole card to play/pause
            card.addEventListener('click', (e) => {
                // Only trigger if not clicking on buttons or slider
                if (!e.target.matches('button') && !e.target.matches('input')) {
                    if (isPlaying) {
                        audio.pause();
                        playBtn.textContent = 'Play';
                        isPlaying = false;
                    } else {
                        audio.play();
                        playBtn.textContent = 'Pause';
                        isPlaying = true;
                        
                        audio.onended = () => {
                            playBtn.textContent = 'Play';
                            isPlaying = false;
                        };
                    }
                }
            });
            
            // Delete functionality
            deleteBtn.addEventListener('click', async (e) => {
                e.stopPropagation(); // Prevent card click event
                
                try {
                    // Remove from IndexedDB
                    await deleteSoundFromDB(sound.id);
                    
                    // Remove from global array
                    sounds = sounds.filter(s => s.id !== sound.id);
                    
                    // Revoke object URL to free memory
                    if (audioObjects[sound.id]) {
                        URL.revokeObjectURL(audioObjects[sound.id].objectUrl);
                        delete audioObjects[sound.id];
                    }
                    
                    // Re-render the list
                    renderAudioCards();
                } catch (error) {
                    console.error('Error deleting sound:', error);
                }
            });
        });
    }
    
    // Helper function to format time in mm:ss
    function formatTime(seconds) {
        if (isNaN(seconds)) return '00:00';
        
        const min = Math.floor(seconds / 60);
        const sec = Math.floor(seconds % 60);
        return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
    }
    
    // Add new sound functionality
    addButton.addEventListener('click', () => {
        const file = audioFileInput.files[0];
        if (!file) {
            alert('Please select an audio file first');
            return;
        }
        
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                // Create a sound object with the file data
                const id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
                
                const sound = {
                    id: id,
                    name: file.name,
                    fileType: file.type,
                    fileData: Array.from(new Uint8Array(e.target.result)) // Convert to array for storage
                };
                
                // Save to IndexedDB
                await saveSoundToDB(sound);
                
                // Add to global array
                sounds.push(sound);
                
                // Re-render the list
                renderAudioCards();
                
                // Reset file input
                audioFileInput.value = '';
            } catch (error) {
                console.error('Error saving sound:', error);
            }
        };
        reader.readAsArrayBuffer(file);
    });
});